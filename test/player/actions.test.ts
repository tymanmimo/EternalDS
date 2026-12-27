const test = require('node:test');
const assert = require('node:assert/strict');

const { createPlayerActions } = require('../../dist/player/actions') as typeof import('../../src/player/actions');

interface FakePlaylist {
    id: string;
    source: string;
    url: string;
    title: string;
    type: 'album' | 'playlist';
    tracks: unknown[];
}

interface FakeQueue {
    currentTrack: unknown;
    repeatMode: number;
    node: { isPaused: () => boolean; setPaused: (value: boolean) => boolean; skip: () => boolean };
    history: { previousTrack?: unknown; back: () => Promise<unknown> };
    metadata?: {
        lastMessage?: { delete: () => Promise<unknown> };
        collectionLoop?: { key: string; playlist: FakePlaylist };
    };
    setRepeatMode: (mode: number) => void;
    delete: () => void;
}

const makePlaylist = (type: FakePlaylist['type'] = 'album'): FakePlaylist => ({
    id: `${type}-id`,
    source: 'spotify',
    url: `https://example.com/${type}`,
    title: `Test ${type}`,
    type,
    tracks: [{ title: 'Track' }],
});

const makeQueue = (overrides: Partial<FakeQueue> = {}): FakeQueue => ({
    currentTrack: { title: 'Song' },
    repeatMode: 0,
    node: { isPaused: () => false, setPaused: () => true, skip: () => true },
    history: { previousTrack: { title: 'Previous' }, back: async () => undefined },
    setRepeatMode(mode: number) { this.repeatMode = mode; },
    delete() {},
    ...overrides,
});

type ActionQueue = NonNullable<ReturnType<Parameters<typeof createPlayerActions>[0]>>;
const asActionQueue = (queue: FakeQueue) => queue as unknown as ActionQueue;
const actionsFor = (queue: FakeQueue | null) => createPlayerActions(
    () => queue ? asActionQueue(queue) : null,
);

test('player actions report an idle queue consistently', async () => {
    const actions = actionsFor(null);
    assert.equal(actions.togglePause('guild').ok, false);
    assert.equal(actions.skipTrack('guild').message, 'Nothing is playing right now');
    assert.equal((await actions.playPreviousTrack('guild')).ok, false);
    assert.equal(actions.cycleRepeat('guild').ok, false);
    assert.equal(actions.stopPlayback('guild').ok, false);
});

test('pause action toggles node state and reports readiness failures', () => {
    let requested: boolean | undefined;
    const queue = makeQueue({ node: { isPaused: () => false, setPaused: value => { requested = value; return true; }, skip: () => true } });
    const actions = actionsFor(queue);
    assert.deepEqual(actions.togglePause('guild'), { ok: true, message: 'Playback paused' });
    assert.equal(requested, true);
    queue.node.setPaused = () => false;
    assert.equal(actions.togglePause('guild').ok, false);
});

test('failed skip restores track repeat mode', () => {
    const modes: number[] = [];
    const queue = makeQueue({
        repeatMode: 1,
        node: { isPaused: () => false, setPaused: () => true, skip: () => false },
        setRepeatMode(mode: number) { modes.push(mode); this.repeatMode = mode; },
    });
    const result = actionsFor(queue).skipTrack('guild');
    assert.equal(result.ok, false);
    assert.deepEqual(modes, [0, 1]);
});

test('successful skip disables track repeat and previous goes back', async () => {
    let backed = false;
    const queue = makeQueue({
        repeatMode: 1,
        history: { previousTrack: {}, back: async () => { backed = true; } },
    });
    const actions = actionsFor(queue);
    assert.equal(actions.skipTrack('guild').ok, true);
    assert.equal(queue.repeatMode, 0);
    assert.equal((await actions.playPreviousTrack('guild')).ok, true);
    assert.equal(backed, true);
});

test('repeat cycles through track, collection, and off modes', () => {
    const playlist = makePlaylist();
    const queue = makeQueue({
        currentTrack: { title: 'Song', playlist },
        metadata: {},
    });
    const actions = actionsFor(queue);

    assert.deepEqual(actions.cycleRepeat('guild'), { ok: true, message: 'Track repeat enabled' });
    assert.equal(queue.repeatMode, 1);

    assert.deepEqual(actions.cycleRepeat('guild'), { ok: true, message: 'Album repeat enabled: Test album' });
    assert.equal(queue.repeatMode, 0);
    assert.equal(queue.metadata?.collectionLoop?.playlist, playlist);

    assert.deepEqual(actions.cycleRepeat('guild'), { ok: true, message: 'Repeat disabled' });
    assert.equal(queue.repeatMode, 0);
    assert.equal(queue.metadata?.collectionLoop, undefined);
});

test('repeat skips collection mode for a single track and names playlists', () => {
    const single = makeQueue();
    const singleActions = actionsFor(single);
    assert.equal(singleActions.cycleRepeat('guild').ok, true);
    assert.equal(single.repeatMode, 1);
    assert.equal(singleActions.cycleRepeat('guild').message, 'Repeat disabled');
    assert.equal(single.repeatMode, 0);

    const playlist = makePlaylist('playlist');
    const collection = makeQueue({
        currentTrack: { title: 'Song', playlist },
        repeatMode: 1,
        metadata: {},
    });
    assert.equal(actionsFor(collection).cycleRepeat('guild').message, 'Playlist repeat enabled: Test playlist');
});

test('stop clears repeat state and message metadata before deleting', async () => {
    const events: string[] = [];
    const playlist = makePlaylist();
    const queue = makeQueue({
        metadata: {
            lastMessage: { delete: async () => { events.push('message'); } },
            collectionLoop: { key: 'spotify:album-id', playlist },
        },
        delete() {
            const metadata = this.metadata;
            events.push(metadata?.lastMessage === undefined && metadata?.collectionLoop === undefined
                ? 'queue-cleared'
                : 'queue-not-cleared');
        },
    });
    const actions = actionsFor(queue);
    assert.equal(actions.stopPlayback('guild').ok, true);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(events, ['queue-cleared', 'message']);
});
