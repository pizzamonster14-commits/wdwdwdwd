# Discord Giveaway Bot

## Overview
A comprehensive Discord bot for managing giveaways with invite tracking functionality. The bot allows server administrators to create giveaways where participants earn entries by inviting new members to the server. Features include automatic role assignment, personal invite link generation, leaderboards, and interactive UI buttons.

## Features
- **Create Giveaways**: Customizable prizes, durations, and required invite counts
- **Invite Tracking**: Automatic tracking of user invites with personal invite links
- **Role Assignment**: Automatically assigns roles to participants when they join
- **Interactive UI**: User-friendly buttons for joining/leaving giveaways
- **Interactive Control Panel**: Clean panel interface with buttons for common actions
- **Leaderboards**: View top participants by invite count
- **Multiple Commands**: List giveaways, check invites, end giveaways, and more
- **Auto Winner Selection**: Randomly selects winners from qualified participants
- **Fallback Invite System**: Uses https://discord.gg/rYrjHuFE when temporary invite creation fails

## Recent Changes
- 2025-10-18: Initial bot implementation with full giveaway and invite tracking system
- 2025-10-18: Added interactive buttons for giveaway participation
- 2025-10-18: Implemented automatic role management and personal invite link generation
- 2025-10-18: Fixed invite tracking to correctly preserve participant IDs through the invite creation flow
- 2025-10-18: Fixed winner selection to ensure consistent winner announcement
- 2025-10-18: Added embed safety checks to prevent errors from malformed messages
- 2025-10-18: Added interactive control panel (!panel) with buttons for common actions
- 2025-10-18: Implemented fallback invite system using https://discord.gg/rYrjHuFE when temp invites fail
- 2025-10-18: Added modal popups for creating, ending, and checking giveaway results via control panel
- 2025-10-18: Implemented permission checks for all admin panel actions

## Project Architecture
- **Node.js**: Runtime environment
- **Discord.js v14**: Discord API wrapper for bot functionality
- **In-Memory Storage**: Uses Maps for giveaway and invite data storage
- **Event-Driven**: Leverages Discord events for invite tracking and member management

## Bot Commands
- `!creategiveaway <prize> <duration_minutes> <required_invites> [role_name]` - Create a new giveaway (Admin only)
- `!endgiveaway <giveaway_id>` - End a giveaway early (Admin only)
- `!listgiveaways` - Show all active giveaways
- `!leaderboard <giveaway_id>` - Show top participants for a specific giveaway
- `!myinvites [giveaway_id]` - Check your total invites or giveaway-specific progress
- `!panel` - Display interactive control panel with buttons for common actions
- `!help` - Display all available commands

## Setup Requirements
1. Discord Bot Token with the following intents enabled:
   - Server Members Intent
   - Message Content Intent
2. Bot permissions required:
   - Manage Roles
   - Create Invite
   - Manage Server
   - Send Messages
   - Embed Links

## Technical Architecture Details

### Invite Tracking Data Flow
The invite tracking system maintains a distributed state across three data structures to ensure accurate attribution:

1. **inviteTracking Map**: `Map<guildId, Map<inviteCode, {uses, inviter}>>`
   - Caches all invites for each server
   - Stores the **participant's ID** as the inviter (not the bot's ID)
   - Updated on inviteCreate, guildMemberAdd, and inviteDelete events

2. **userInvites Map**: `Map<"guildId-userId", inviteCount>`
   - Tracks total invite count per user per server
   - Increments when someone joins via their invite
   - Persists across giveaways

3. **giveaway.participants Map**: `Map<userId, {inviteCode, inviteCount, joinedAt}>`
   - Stores per-giveaway participant data
   - **Real-time updates**: When userInvites increments, all active giveaway entries are updated

### Critical Implementation Notes

**Invite Attribution Flow:**
1. When user joins giveaway via button → Bot creates invite → **Immediately stores participant ID in inviteTracking** (before inviteCreate event fires)
2. inviteCreate event fires → **Only adds entry if not already present** (preserves participant ID)
3. Someone joins via invite → guildMemberAdd compares invite uses → **Uses cached participant ID** (not Discord's inviter which would be the bot)
4. Participant's invite count increments in userInvites
5. **All active giveaway entries for that participant are updated in real-time**

**Why This Matters:**
Discord reports the bot as the inviter for bot-created invites. By storing the participant ID before the inviteCreate event and preventing overwrites, we maintain correct attribution throughout the invite lifecycle.

## Environment Variables
- `DISCORD_BOT_TOKEN`: Your Discord bot authentication token
