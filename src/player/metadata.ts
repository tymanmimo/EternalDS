import type { Playlist } from 'discord-player';
import type { Message, TextChannel } from 'discord.js';

export interface CollectionLoop {
    key: string;
    playlist: Playlist;
}

export interface PlayerMetadata {
    channel: TextChannel;
    lastMessage?: Message;
    collectionLoop?: CollectionLoop;
}
