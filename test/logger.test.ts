const test = require('node:test');
const assert = require('node:assert/strict');

const { createLogger, getErrorMessage } = require('../dist/logger') as typeof import('../src/logger');

const fixedNow = () => new Date(2026, 0, 1, 14, 2, 3);

test('logger formats levels with an aligned time and label', () => {
    const messages: string[] = [];
    const logger = createLogger({ write: message => messages.push(message), now: fixedNow, colors: false, debug: true });
    logger.info('starting');
    logger.success('ready');
    logger.ready('online');
    logger.warn('careful');
    logger.error('failed');
    logger.debug('details');
    assert.deepEqual(messages, [
        '14:02:03  INFO   starting',
        '14:02:03  OK     ready',
        '14:02:03  READY  online',
        '14:02:03  WARN   careful',
        '14:02:03  ERROR  failed',
        '14:02:03  DEBUG  details',
    ]);
});

test('logger hides debug messages unless debug is enabled', () => {
    const messages: string[] = [];
    const logger = createLogger({ write: message => messages.push(message), now: fixedNow, colors: false, debug: false });
    logger.debug('hidden');
    assert.deepEqual(messages, []);
});

test('logger adds ANSI colors when enabled', () => {
    const messages: string[] = [];
    const logger = createLogger({ write: message => messages.push(message), now: fixedNow, colors: true, debug: false });
    logger.info('colored');
    assert.equal(messages[0], '\x1b[90m14:02:03\x1b[0m  \x1b[36mINFO \x1b[0m  colored');
});

test('logger renders an aligned startup summary', () => {
    const messages: string[] = [];
    const logger = createLogger({ write: message => messages.push(message), now: fixedNow, colors: false, debug: false });
    logger.summary([['Bot', 'EternalDS#2255'], ['Extractors', '2']]);
    logger.summary([]);
    assert.deepEqual(messages, [
        '',
        '  Bot         EternalDS#2255',
        '  Extractors  2',
        '',
    ]);
});

test('logger reads color and debug defaults from the environment', () => {
    const previousNoColor = process.env.NO_COLOR;
    const previousForceColor = process.env.FORCE_COLOR;
    const previousLogLevel = process.env.LOG_LEVEL;
    const messages: string[] = [];
    try {
        process.env.NO_COLOR = '1';
        delete process.env.LOG_LEVEL;
        const plain = createLogger({ write: message => messages.push(message), now: fixedNow });
        process.env.LOG_LEVEL = 'debug';
        plain.debug('plain debug');
        delete process.env.NO_COLOR;
        process.env.FORCE_COLOR = '1';
        const colored = createLogger({ write: message => messages.push(message), now: fixedNow });
        colored.info('colored');
        assert.equal(messages[0], '14:02:03  DEBUG  plain debug');
        assert.ok(messages[1]?.includes('\x1b[36mINFO \x1b[0m'));
    } finally {
        if (previousNoColor === undefined) delete process.env.NO_COLOR;
        else process.env.NO_COLOR = previousNoColor;
        if (previousForceColor === undefined) delete process.env.FORCE_COLOR;
        else process.env.FORCE_COLOR = previousForceColor;
        if (previousLogLevel === undefined) delete process.env.LOG_LEVEL;
        else process.env.LOG_LEVEL = previousLogLevel;
    }
});

test('getErrorMessage extracts a readable error message', () => {
    assert.equal(getErrorMessage(new Error('broken')), 'broken');
    assert.equal(getErrorMessage('text'), 'text');
});
