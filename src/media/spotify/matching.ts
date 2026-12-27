import type { Track } from 'discord-player';

const variantTokens = new Set([
    'acoustic',
    'cover',
    'instrumental',
    'karaoke',
    'live',
    'nightcore',
    'remix',
    'reverb',
    'slowed',
    'sped',
]);

const artistSeparator = /\s*[,;]\s*/;

const tokenize = (value: string): string[] => {
    return value
        .normalize('NFKD')
        .replace(/\p{M}/gu, '')
        .toLocaleLowerCase('en-US')
        .match(/[\p{L}\p{N}]+/gu) ?? [];
};

const splitArtists = (value: string): string[][] => {
    return value
        .split(artistSeparator)
        .map(artist => tokenize(artist))
        .filter(tokens => tokens.length > 0);
};

const coverage = (expected: string[], actual: Set<string>) => {
    if (!expected.length) return 0;
    return expected.filter(token => actual.has(token)).length / expected.length;
};

const matchesArtist = (artist: string[], identity: Set<string>, compactIdentity: string) => {
    if (artist.every(token => identity.has(token))) return true;
    const compactArtist = artist.join('');
    return compactArtist.length >= 3 && compactIdentity.includes(compactArtist);
};

export const getSpotifyMatchScore = (spotifyTrack: Track, youtubeTrack: Track) => {
    const spotifyTitle = tokenize(spotifyTrack.title);
    const youtubeTitle = new Set(tokenize(youtubeTrack.title));
    const spotifyArtists = splitArtists(spotifyTrack.author);
    const youtubeIdentityTokens = tokenize(`${youtubeTrack.author} ${youtubeTrack.title}`);
    const youtubeIdentity = new Set(youtubeIdentityTokens);
    const youtubeIdentityCompact = youtubeIdentityTokens.join('');

    const hasUnexpectedVariant = [...variantTokens].some(token => {
        return youtubeTitle.has(token) && !spotifyTitle.includes(token);
    });
    if (hasUnexpectedVariant) return null;

    const titleCoverage = coverage(spotifyTitle, youtubeTitle);
    const matchedArtists = spotifyArtists.filter(artist => {
        return matchesArtist(artist, youtubeIdentity, youtubeIdentityCompact);
    }).length;
    if (titleCoverage < 0.8 || matchedArtists === 0) return null;

    const durationDifference = Math.abs(spotifyTrack.durationMS - youtubeTrack.durationMS);
    const durationTolerance = Math.max(12_000, spotifyTrack.durationMS * 0.08);
    if (!youtubeTrack.durationMS || durationDifference > durationTolerance) return null;

    const artistCoverage = matchedArtists / spotifyArtists.length;
    const durationScore = 1 - durationDifference / durationTolerance;
    return titleCoverage * 0.55 + artistCoverage * 0.3 + durationScore * 0.15;
};
