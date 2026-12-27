import dotenv from 'dotenv';
import { Client, GatewayIntentBits } from 'discord.js';
import { registerInteractionHandler } from './bot/interactionHandler';
import { createLogger, getErrorMessage } from './logger';
import { startYoutubeDlUpdater } from './media/youtube/updater';
import { setupPlayer } from './player/setupPlayer';

const envResult = dotenv.config({ quiet: true });
const logger = createLogger();
const startedAt = performance.now();

const isEnabled = (value: string | undefined) => {
    return !['0', 'false'].includes((value ?? 'true').toLowerCase());
};

const main = async () => {
    logger.info('Eternal DS starting...');
    if (envResult.error) {
        logger.warn('Unable to load .env; using process environment');
        logger.debug(getErrorMessage(envResult.error));
    } else {
        logger.success('Environment loaded from .env');
    }

    const token = process.env.TOKEN;
    if (!token) {
        logger.error('TOKEN is missing. Copy .env.example to .env and set TOKEN.');
        process.exitCode = 1;
        return;
    }

    const client = new Client({
        intents: [
            GatewayIntentBits.Guilds,
            GatewayIntentBits.GuildVoiceStates,
        ],
    });

    logger.info('Initializing player and extractors...');
    const player = await setupPlayer(client);
    logger.success('Player and extractors ready');
    registerInteractionHandler(client, player);
    startYoutubeDlUpdater();
    logger.info('Connecting to Discord...');

    client.once('clientReady', () => {
        const autoUpdate = isEnabled(process.env.YOUTUBE_DL_AUTO_UPDATE);
        const proxy = Boolean(process.env.YOUTUBE_PROXY);
        const timings = isEnabled(process.env.PERFORMANCE_LOGGING);
        logger.ready('Connected to Discord');
        logger.summary([
            ['Bot', client.user?.tag ?? 'unknown'],
            ['Guilds', String(client.guilds.cache.size)],
            ['Node', `${process.version} (${process.platform} ${process.arch})`],
            ['Extractors', String(player.extractors.store.size)],
            ['yt-dlp', `auto-update ${autoUpdate ? 'on' : 'off'}, proxy ${proxy ? 'on' : 'off'}`],
            ['Timings', timings ? 'on' : 'off'],
            ['Startup', `${Math.round(performance.now() - startedAt)}ms`],
        ]);
    });

    await client.login(token);
};

main().catch(error => {
    logger.error(`Bot failed to start: ${getErrorMessage(error)}`);
    logger.debug(error instanceof Error ? (error.stack ?? error.message) : String(error));
    process.exitCode = 1;
});
