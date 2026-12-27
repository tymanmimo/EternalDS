import { GuildQueue, Track } from 'discord-player';
import {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    EmbedBuilder,
} from 'discord.js';
import type { PlayerMetadata } from './metadata';
import { getCollectionLoop, getRepeatMode } from './repeat';

export const playerControlIds = {
    previous: 'previous',
    pauseResume: 'pause_resume',
    skip: 'skip',
    repeat: 'repeat',
    stop: 'stop',
} as const;

const getRepeatButtonLabel = (queue: GuildQueue) => {
    const mode = getRepeatMode(queue);
    if (mode === 'track') return '↻ 1';
    if (mode === 'collection') return '↻ ∞';
    return '⟳';
};

const getRepeatStatus = (queue: GuildQueue) => {
    const mode = getRepeatMode(queue);
    if (mode === 'track') return 'Track';
    if (mode === 'collection') {
        const playlist = getCollectionLoop(queue)?.playlist;
        if (playlist) {
            const label = playlist.type === 'album' ? 'Album' : 'Playlist';
            return `${label}: ${playlist.title}`.slice(0, 1000);
        }
    }
    return 'Off';
};

export const createPlayerControls = (queue: GuildQueue) => {
    const repeatMode = getRepeatMode(queue);
    return new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
            .setCustomId(playerControlIds.previous)
            .setLabel('⏮')
            .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId(playerControlIds.pauseResume)
            .setLabel(queue.node.isPaused() ? '▶' : '⏸')
            .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId(playerControlIds.skip)
            .setLabel('⏭')
            .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId(playerControlIds.repeat)
            .setLabel(getRepeatButtonLabel(queue))
            .setStyle(repeatMode === 'off' ? ButtonStyle.Secondary : ButtonStyle.Primary),
        new ButtonBuilder()
            .setCustomId(playerControlIds.stop)
            .setLabel('⊘')
            .setStyle(ButtonStyle.Danger),
    );
};

export const createNowPlayingEmbed = (queue: GuildQueue, track: Track) => {
    const embed = new EmbedBuilder()
        .setTitle(track.title.toUpperCase())
        .setURL(track.url)
        .setThumbnail(track.bridgedTrack?.thumbnail || track.thumbnail)
        .addFields(
            { name: 'Artist', value: `\`${track.author}\``, inline: true },
            { name: 'Duration', value: `\`${track.duration}\``, inline: true },
            { name: 'Repeat', value: `\`${getRepeatStatus(queue)}\``, inline: true },
        )
        .setColor('#a600ff');
    if (track.requestedBy?.username) {
        embed.setFooter({
            text: `Ordered by ${track.requestedBy.username}`,
            iconURL: track.requestedBy.displayAvatarURL(),
        });
    }
    return embed;
};

export const handlePlayerStart = async (queue: GuildQueue, track: Track) => {
    const metadata = queue.metadata as PlayerMetadata;
    if (!metadata?.channel) return;

    const messagePayload = {
        embeds: [createNowPlayingEmbed(queue, track)],
        components: [createPlayerControls(queue)],
    };

    if (metadata.lastMessage) {
        try {
            await metadata.lastMessage.edit(messagePayload);
            return;
        } catch {
            metadata.lastMessage = undefined;
        }
    }

    metadata.lastMessage = await metadata.channel.send(messagePayload);
};

export const handleEmptyQueue = async (queue: GuildQueue) => {
    const metadata = queue.metadata as PlayerMetadata;
    await metadata?.lastMessage?.edit({ components: [] }).catch(() => undefined);
};
