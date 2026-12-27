import { REST, Routes } from 'discord.js';
import dotenv from 'dotenv';
import { commandDefinitions } from './bot/commandDefinitions';
import { createLogger, getErrorMessage } from './logger';

dotenv.config({ quiet: true });

const logger = createLogger();
const { TOKEN, CLIENT_ID } = process.env;

if (!TOKEN || !CLIENT_ID) {
    logger.error('Missing TOKEN or CLIENT_ID');
    process.exit(1);
}

const rest = new REST({ version: '10' }).setToken(TOKEN);

(async () => {
    try {
        logger.info('Deploying global slash commands...');
        await rest.put(
            Routes.applicationCommands(CLIENT_ID),
            { body: commandDefinitions },
        );
        logger.success('Successfully reloaded global slash commands');
    } catch (error) {
        logger.error(`Unable to deploy slash commands: ${getErrorMessage(error)}`);
        logger.debug(error instanceof Error ? (error.stack ?? error.message) : String(error));
        process.exitCode = 1;
    }
})();
