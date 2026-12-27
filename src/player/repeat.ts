import { QueueRepeatMode } from 'discord-player';
import type { GuildQueue, Playlist } from 'discord-player';
import type { PlayerMetadata } from './metadata';

export type RepeatMode = 'off' | 'track' | 'collection';

const getPlaylistKey = (playlist: Playlist) => {
    return `${playlist.source}:${playlist.id || playlist.url}`;
};

const getMetadata = (queue: GuildQueue) => {
    return queue.metadata as PlayerMetadata | undefined;
};

export const getCollectionLoop = (queue: GuildQueue) => {
    return getMetadata(queue)?.collectionLoop;
};

export const getRepeatMode = (queue: GuildQueue): RepeatMode => {
    if (getCollectionLoop(queue)) return 'collection';
    return queue.repeatMode === QueueRepeatMode.TRACK ? 'track' : 'off';
};

export const advanceRepeatMode = (queue: GuildQueue): RepeatMode => {
    const mode = getRepeatMode(queue);
    const metadata = getMetadata(queue);

    if (mode === 'off') {
        if (metadata) delete metadata.collectionLoop;
        queue.setRepeatMode(QueueRepeatMode.TRACK);
        return 'track';
    }

    if (mode === 'collection') {
        if (metadata) delete metadata.collectionLoop;
        queue.setRepeatMode(QueueRepeatMode.OFF);
        return 'off';
    }

    const playlist = queue.currentTrack?.playlist;
    if (metadata && playlist?.tracks.length) {
        metadata.collectionLoop = { key: getPlaylistKey(playlist), playlist };
        queue.setRepeatMode(QueueRepeatMode.OFF);
        return 'collection';
    }

    queue.setRepeatMode(QueueRepeatMode.OFF);
    return 'off';
};

export const handleRepeatFinish = (queue: GuildQueue) => {
    const loop = getCollectionLoop(queue);
    if (!loop) return;

    const hasUpcomingTrack = queue.tracks.some(track => {
        const playlist = track.playlist;
        return Boolean(playlist && getPlaylistKey(playlist) === loop.key);
    });
    if (hasUpcomingTrack) return;

    queue.addTrack(loop.playlist);
};
