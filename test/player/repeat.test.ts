const test = require('node:test');
const assert = require('node:assert/strict');

const { handleRepeatFinish } = require('../../dist/player/repeat') as typeof import('../../src/player/repeat');

interface FakePlaylist {
    id: string;
    source: string;
    url: string;
    title: string;
    type: 'album' | 'playlist';
    tracks: unknown[];
}

interface FakeTrack {
    title: string;
    playlist?: FakePlaylist;
}

const makePlaylist = (id = 'album-1'): FakePlaylist => ({
    id,
    source: 'spotify',
    url: `https://example.com/${id}`,
    title: 'Test album',
    type: 'album',
    tracks: [{ title: 'Track' }],
});

const makeQueue = (loop?: { key: string; playlist: FakePlaylist }, upcoming: FakeTrack[] = []) => {
    const added: FakePlaylist[] = [];
    const queue = {
        metadata: loop ? { collectionLoop: loop } : {},
        tracks: { some: (predicate: (track: FakeTrack) => boolean) => upcoming.some(predicate) },
        addTrack: (playlist: FakePlaylist) => { added.push(playlist); },
    };
    const asQueue = queue as unknown as Parameters<typeof handleRepeatFinish>[0];
    return { queue: asQueue, added };
};

test('repeat finish re-adds the collection when no collection tracks are upcoming', () => {
    const playlist = makePlaylist();
    const otherPlaylist = makePlaylist('playlist-1');
    const { queue, added } = makeQueue(
        { key: 'spotify:album-1', playlist },
        [{ title: 'Unrelated', playlist: otherPlaylist }],
    );
    handleRepeatFinish(queue);
    assert.deepEqual(added, [playlist]);
});

test('repeat finish skips re-adding while another collection track is queued', () => {
    const playlist = makePlaylist();
    const copy = makePlaylist();
    const { queue, added } = makeQueue(
        { key: 'spotify:album-1', playlist },
        [{ title: 'Next', playlist: copy }],
    );
    handleRepeatFinish(queue);
    assert.deepEqual(added, []);
});

test('repeat finish ignores queues without an active collection loop', () => {
    const { queue, added } = makeQueue(undefined, [{ title: 'Unrelated' }]);
    handleRepeatFinish(queue);
    assert.deepEqual(added, []);
});
