const test = require('node:test');
const assert = require('node:assert/strict');

const {
    createNowPlayingEmbed,
    createPlayerControls,
    handleEmptyQueue,
    handlePlayerStart,
    playerControlIds,
} = require('../../dist/player/ui') as typeof import('../../src/player/ui');

interface FakePlaylist {
    id: string;
    source: string;
    url: string;
    title: string;
    type: 'album' | 'playlist';
    tracks: unknown[];
}

interface FakeQueue {
    node: { isPaused: () => boolean };
    repeatMode: number;
    metadata?: FakeMetadata;
}

interface FakeMessage {
    id?: string;
    edit?: (payload: unknown) => Promise<unknown>;
}

interface FakeMetadata {
    channel?: { send: (payload: unknown) => Promise<FakeMessage> };
    lastMessage?: FakeMessage;
    collectionLoop?: { key: string; playlist: FakePlaylist };
}

interface FakeTrack {
    title: string;
    url: string;
    thumbnail: string;
    author: string;
    duration: string;
    requestedBy?: { username: string; displayAvatarURL: () => string };
}

const queue = (paused = false, repeatMode = 0, metadata?: FakeMetadata): FakeQueue => ({
    node: { isPaused: () => paused },
    repeatMode,
    metadata,
});
const asQueue = (value: FakeQueue) => value as unknown as Parameters<typeof createPlayerControls>[0];
const asTrack = (value: FakeTrack) => value as unknown as Parameters<typeof handlePlayerStart>[1];
interface ButtonData { custom_id: string; label?: string; style: number }

const makePlaylist = (type: FakePlaylist['type'] = 'album'): FakePlaylist => ({
    id: `${type}-id`,
    source: 'spotify',
    url: `https://example.com/${type}`,
    title: `Test ${type}`,
    type,
    tracks: [{ title: 'Track' }],
});

test('player controls have stable IDs and reflect pause and repeat states', () => {
    const idle = createPlayerControls(asQueue(queue())).toJSON().components as ButtonData[];
    assert.deepEqual(idle.map(button => button.custom_id), Object.values(playerControlIds));
    assert.equal(idle[1].label, '⏸');
    assert.equal(idle[3].label, '⟳');
    assert.equal(idle[3].style, 2);

    const active = createPlayerControls(asQueue(queue(true, 1))).toJSON().components as ButtonData[];
    assert.equal(active[1].label, '▶');
    assert.equal(active[3].label, '↻ 1');
    assert.equal(active[3].style, 1);
});

test('player controls show the collection loop state', () => {
    const album = makePlaylist();
    const albumQueue = queue(false, 0, {
        collectionLoop: { key: 'spotify:album-id', playlist: album },
    });
    const albumButton = (createPlayerControls(asQueue(albumQueue)).toJSON().components as ButtonData[])[3];
    assert.equal(albumButton.label, '↻ ∞');
    assert.equal(albumButton.style, 1);

    const playlist = makePlaylist('playlist');
    const playlistQueue = queue(false, 0, {
        collectionLoop: { key: 'spotify:playlist-id', playlist },
    });
    const playlistButton = (createPlayerControls(asQueue(playlistQueue)).toJSON().components as ButtonData[])[3];
    assert.equal(playlistButton.label, '↻ ∞');
    assert.equal(playlistButton.style, 1);
});

test('now-playing embed shows the active repeat mode', () => {
    const playlist = makePlaylist();
    const loopQueue = queue(false, 0, {
        collectionLoop: { key: 'spotify:album-id', playlist },
    });
    const embed = createNowPlayingEmbed(asQueue(loopQueue), asTrack({
        title: 'Song', url: 'https://example.com/song', thumbnail: 'https://example.com/thumb.jpg', author: 'Artist', duration: '1:00',
    })).toJSON();
    const repeatField = embed.fields?.find(field => field.name === 'Repeat');
    assert.equal(repeatField?.value, '`Album: Test album`');

    const trackEmbed = createNowPlayingEmbed(asQueue(queue(false, 1)), asTrack({
        title: 'Song', url: 'https://example.com/song', thumbnail: 'https://example.com/thumb.jpg', author: 'Artist', duration: '1:00',
    })).toJSON();
    assert.equal(trackEmbed.fields?.find(field => field.name === 'Repeat')?.value, '`Track`');
});

test('player start sends a now-playing message without an undefined requester footer', async () => {
    let sent: unknown;
    const metadata: FakeMetadata = { channel: { send: async payload => { sent = payload; return { id: 'message' }; } } };
    const fakeQueue = { ...queue(), metadata };
    await handlePlayerStart(asQueue(fakeQueue), asTrack({
        title: 'Song', url: 'https://example.com/song', thumbnail: 'https://example.com/thumb.jpg', author: 'Artist', duration: '1:00',
    }));
    const payload = sent as { embeds: Array<{ toJSON: () => { title?: string; footer?: unknown; fields?: Array<{ name: string; value: string }> } }> };
    const embed = payload.embeds[0]!.toJSON();
    assert.equal(embed.title, 'SONG');
    assert.equal(embed.footer, undefined);
    assert.equal(embed.fields?.find(field => field.name === 'Repeat')?.value, '`Off`');
    assert.equal(metadata.lastMessage?.id, 'message');
});

test('player start edits the prior message and falls back to send after edit failure', async () => {
    let sends = 0;
    const metadata: FakeMetadata = {
        channel: { send: async () => { sends++; return { id: 'new' }; } },
        lastMessage: { edit: async () => { throw new Error('deleted'); } },
    };
    await handlePlayerStart(asQueue({ ...queue(), metadata }), asTrack({
        title: 'Song', url: 'https://example.com/song', thumbnail: 'https://example.com/thumb.jpg', author: 'Artist', duration: '1:00',
        requestedBy: { username: 'listener', displayAvatarURL: () => 'https://example.com/avatar.jpg' },
    }));
    assert.equal(sends, 1);
    assert.equal(metadata.lastMessage?.id, 'new');
});

test('empty queue removes controls and tolerates missing messages', async () => {
    let payload: unknown;
    await handleEmptyQueue(asQueue({ ...queue(), metadata: { lastMessage: { edit: async value => { payload = value; } } } }));
    assert.deepEqual(payload, { components: [] });
    await handleEmptyQueue(asQueue({ ...queue(), metadata: {} }));
});
