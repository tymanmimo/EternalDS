type LogKind = 'debug' | 'info' | 'success' | 'ready' | 'warn' | 'error';

interface LogStyle {
    label: string;
    color: string;
}

export interface LoggerOptions {
    write?: (message: string) => void;
    now?: () => Date;
    colors?: boolean;
    debug?: boolean;
}

export interface Logger {
    debug: (message: string) => void;
    info: (message: string) => void;
    success: (message: string) => void;
    ready: (message: string) => void;
    warn: (message: string) => void;
    error: (message: string) => void;
    summary: (entries: ReadonlyArray<readonly [string, string]>) => void;
}

const reset = '\x1b[0m';
const dim = '\x1b[90m';

const styles: Record<LogKind, LogStyle> = {
    debug: { label: 'DEBUG', color: '\x1b[90m' },
    info: { label: 'INFO', color: '\x1b[36m' },
    success: { label: 'OK', color: '\x1b[32m' },
    ready: { label: 'READY', color: '\x1b[1;32m' },
    warn: { label: 'WARN', color: '\x1b[33m' },
    error: { label: 'ERROR', color: '\x1b[31m' },
};

const supportsColors = (env: NodeJS.ProcessEnv) => {
    if ('NO_COLOR' in env) return false;
    if (['0', 'false'].includes((env.FORCE_COLOR ?? '').toLowerCase())) return false;
    if (env.FORCE_COLOR) return true;
    return Boolean(process.stdout.isTTY) && env.TERM !== 'dumb';
};

const isDebugEnabled = (env: NodeJS.ProcessEnv) => {
    return (env.LOG_LEVEL ?? '').toLowerCase() === 'debug';
};

const formatTime = (date: Date) => {
    return [date.getHours(), date.getMinutes(), date.getSeconds()]
        .map(value => String(value).padStart(2, '0'))
        .join(':');
};

export const getErrorMessage = (error: unknown) => {
    return error instanceof Error ? error.message : String(error);
};

export const createLogger = (options: LoggerOptions = {}): Logger => {
    const write = options.write ?? (message => { process.stdout.write(`${message}\n`); });
    const now = options.now ?? (() => new Date());
    const colors = options.colors ?? supportsColors(process.env);

    const isDebug = () => options.debug ?? isDebugEnabled(process.env);
    const paint = (value: string, color: string) => colors ? `${color}${value}${reset}` : value;

    const emit = (kind: LogKind, message: string) => {
        if (kind === 'debug' && !isDebug()) return;
        const style = styles[kind];
        const time = paint(formatTime(now()), dim);
        const label = paint(style.label.padEnd(5), style.color);
        write(`${time}  ${label}  ${message}`);
    };

    return {
        debug: message => emit('debug', message),
        info: message => emit('info', message),
        success: message => emit('success', message),
        ready: message => emit('ready', message),
        warn: message => emit('warn', message),
        error: message => emit('error', message),
        summary: entries => {
            if (!entries.length) return;
            const width = Math.max(...entries.map(([label]) => label.length));
            write('');
            for (const [label, value] of entries) {
                write(`  ${paint(label.padEnd(width), dim)}  ${value}`);
            }
            write('');
        },
    };
};

/* node:coverage disable */
export const logger = createLogger();
/* node:coverage enable */
