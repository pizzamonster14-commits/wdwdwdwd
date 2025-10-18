# Discord Giveaway Bot with Invite Tracking

A powerful Discord bot for managing giveaways with advanced invite tracking functionality. Participants earn entries by inviting new members to your server, with real-time tracking and automatic winner selection.

## Features

- **Create Giveaways**: Customizable prizes, durations, and required invite counts
- **Real-Time Invite Tracking**: Automatic tracking of user invites with personal invite links
- **Role Assignment**: Automatically assigns roles to participants when they join
- **Interactive UI**: User-friendly buttons for joining/leaving giveaways
- **Leaderboards**: View top participants by invite count for active giveaways
- **Multiple Commands**: List giveaways, check invites, end giveaways, and more
- **Smart Winner Selection**: Randomly selects winners from qualified participants based on invite requirements

## Setup Instructions

### 1. Create Discord Bot

1. Go to [Discord Developer Portal](https://discord.com/developers/applications)
2. Click "New Application" and give it a name
3. Go to the "Bot" section in the left sidebar
4. Click "Add Bot" if you haven't already
5. Under the token section, click "Reset Token" and copy your bot token
6. **Enable Privileged Gateway Intents** (very important):
   - ✅ SERVER MEMBERS INTENT
   - ✅ MESSAGE CONTENT INTENT

### 2. Set Bot Permissions

1. Go to OAuth2 > URL Generator
2. Select scopes:
   - ✅ bot
   - ✅ applications.commands
3. Select bot permissions:
   - ✅ Manage Roles
   - ✅ Create Invite
   - ✅ Manage Server
   - ✅ Send Messages
   - ✅ Embed Links
   - ✅ Read Message History
4. Copy the generated URL and invite the bot to your server

### 3. Configure Environment

Add your Discord Bot Token to the Replit Secrets:
- Key: `DISCORD_BOT_TOKEN`
- Value: Your bot token from step 1

### 4. Run the Bot

The bot will start automatically. You should see:
```
✅ Bot is ready! Logged in as YourBot#1234
📊 Serving X server(s)
🎉 Invite tracking initialized!
```

## Commands

### Admin Commands (Requires "Manage Server" permission)

#### Create Giveaway
```
!creategiveaway <prize> <duration_minutes> <required_invites> [role_name]
```
Creates a new giveaway with customizable parameters.

**Examples:**
```
!creategiveaway "Discord Nitro" 60 5 Participant
!creategiveaway "Premium Role" 120 10
!creategiveaway Gift-Card 30 3
```

**Parameters:**
- `prize`: Name of the prize (use quotes for multi-word prizes)
- `duration_minutes`: How long the giveaway runs (in minutes)
- `required_invites`: Number of invites needed to qualify
- `role_name`: (Optional) Name of the participant role (default: "Giveaway Participant")

#### End Giveaway
```
!endgiveaway <giveaway_id>
```
Ends a giveaway early and selects a winner.

**Example:**
```
!endgiveaway giveaway-1729279123456
```

### User Commands

#### List Giveaways
```
!listgiveaways
```
Shows all active giveaways in the server with participant counts and requirements.

#### Leaderboard
```
!leaderboard <giveaway_id>
```
Displays the top 10 participants for a specific giveaway based on invite count.

**Example:**
```
!leaderboard giveaway-1729279123456
```

#### Check Invites
```
!myinvites [giveaway_id]
```
- Without ID: Shows your total invites in the server
- With ID: Shows your progress in a specific giveaway

**Examples:**
```
!myinvites
!myinvites giveaway-1729279123456
```

#### Help
```
!help
```
Displays all available commands and usage instructions.

#### Control Panel
```
!panel
```
Display an interactive control panel with buttons for easy access to:
- **📋 Active Giveaways**: View all current giveaways
- **📊 My Invites**: Check your invite statistics and progress
- **❓ Help**: View all available commands
- **➕ Create Giveaway**: Opens a popup form to create a new giveaway (Admin only)
- **🛑 End Giveaway**: Opens a popup to end a giveaway early (Admin only)
- **🏆 Check Results**: View detailed results and leaderboard for any giveaway (Admin only)

All panel interactions are private (only you can see the responses).

### Interactive Buttons

Every giveaway message includes interactive buttons:
- **🎟️ Join Giveaway**: Join the giveaway and get your personal invite link
- **❌ Leave Giveaway**: Leave the giveaway and remove your participant role

## How It Works

### Invite Tracking Flow

1. **User Joins Giveaway**: 
   - User clicks "🎟️ Join Giveaway" button
   - Bot assigns participant role
   - Bot creates a unique personal invite link for the user (or uses fallback if creation fails)
   - User's current invite count is captured

2. **Real-Time Tracking**:
   - When someone joins the server using the personal invite link
   - Bot detects which invite was used
   - Bot increments the participant's invite count
   - **All active giveaway entries for that participant are updated in real-time**

3. **Winner Selection**:
   - When giveaway ends (automatically or manually)
   - Bot filters participants who met the required invite count
   - Winner is randomly selected from qualified participants
   - Winner is announced in the channel

### Technical Implementation

The bot uses a sophisticated invite tracking system:

1. **Initial State**: On startup, bot caches all existing invites for each server
2. **Invite Creation**: When bot creates personal invites, it stores the participant's ID (not the bot's ID)
3. **Member Joins**: Bot compares current invites with cached invites to find which one was used
4. **Attribution**: Bot uses the stored participant ID to correctly attribute the invite
5. **Real-Time Updates**: All active giveaway entries for the participant are updated immediately

This ensures accurate tracking even though Discord reports the bot as the inviter for bot-created invites.

## Example Workflow

1. Admin creates a giveaway:
   ```
   !creategiveaway "Discord Nitro" 60 5 GiveawayMember
   ```

2. Users click the "Join Giveaway" button on the giveaway message

3. Each user receives:
   - The "GiveawayMember" role
   - A personal invite link (e.g., `https://discord.gg/abc123`)
   - Instructions to share the link

4. As users invite friends:
   - Their invite count increases automatically
   - They can check progress with `!myinvites giveaway-1729279123456`
   - Others can see the leaderboard with `!leaderboard giveaway-1729279123456`

5. When the giveaway ends:
   - Only participants with 5+ invites qualify
   - Winner is randomly selected from qualified participants
   - Winner is announced in the channel

## Important Notes

- **Bot must have "Manage Roles" permission** to assign participant roles
- **Bot must have "Create Invite" permission** to generate personal invite links
- **Bot role must be higher** than the participant role in the role hierarchy
- **Privileged Gateway Intents must be enabled** in Discord Developer Portal
- **Fallback Invite Link**: If the bot cannot create temporary invites, it uses `https://discord.gg/rYrjHuFE` as a fallback. Invite tracking still works, but multiple participants may share the same link.
- Giveaways are stored in memory - restarting the bot will clear active giveaways
- Invite counts persist across bot restarts as they're tracked via Discord's invite system

## Troubleshooting

### Bot doesn't respond to commands
- Check that the bot is online
- Ensure you're using the `!` prefix
- Verify the bot has "Read Messages" and "Send Messages" permissions

### Can't create giveaways
- Ensure you have "Manage Server" permission
- Check that the bot has "Manage Roles" permission
- Verify the bot role is higher than the participant role

### Invite tracking not working
- Verify "SERVER MEMBERS INTENT" is enabled in Developer Portal
- Ensure the bot has "Create Invite" permission
- Check that the bot was online when the giveaway started

### Role assignment fails
- Ensure the bot has "Manage Roles" permission
- Make sure the bot's role is higher than the participant role in server settings

## Support

If you encounter issues:
1. Check the bot logs for error messages
2. Verify all required permissions are granted
3. Ensure privileged intents are enabled in Discord Developer Portal
4. Make sure the bot was invited with the correct permissions

## Credits

Built with [Discord.js v14](https://discord.js.org/) for modern Discord bot development.
