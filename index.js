const { Client, GatewayIntentBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits, ModalBuilder, TextInputBuilder, TextInputStyle } = require('discord.js');

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildInvites,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent
    ]
});

const giveaways = new Map();
const inviteTracking = new Map();
const userInvites = new Map();
const FALLBACK_INVITE_CODE = 'rYrjHuFE';

client.once('ready', async () => {
    console.log(`✅ Bot is ready! Logged in as ${client.user.tag}`);
    console.log(`📊 Serving ${client.guilds.cache.size} server(s)`);
    
    for (const guild of client.guilds.cache.values()) {
        try {
            const invites = await guild.invites.fetch();
            inviteTracking.set(guild.id, new Map());
            invites.forEach(invite => {
                inviteTracking.get(guild.id).set(invite.code, {
                    uses: invite.uses,
                    inviter: invite.inviter?.id
                });
            });
            console.log(`✅ Initialized invite tracking for: ${guild.name}`);
        } catch (error) {
            console.warn(`⚠️  Cannot fetch invites for ${guild.name}: Missing "Manage Server" permission`);
            inviteTracking.set(guild.id, new Map());
        }
    }
    
    console.log('🎉 Invite tracking initialized!');
});

client.on('inviteCreate', async (invite) => {
    const guildInvites = inviteTracking.get(invite.guild.id) || new Map();
    const existingInvite = guildInvites.get(invite.code);
    
    if (!existingInvite) {
        guildInvites.set(invite.code, {
            uses: invite.uses || 0,
            inviter: invite.inviter?.id
        });
        inviteTracking.set(invite.guild.id, guildInvites);
    }
});

client.on('inviteDelete', async (invite) => {
    const guildInvites = inviteTracking.get(invite.guild.id);
    if (guildInvites) {
        guildInvites.delete(invite.code);
    }
});

client.on('guildMemberAdd', async (member) => {
    const guildInvites = inviteTracking.get(member.guild.id);
    if (!guildInvites) return;
    
    let newInvites;
    try {
        newInvites = await member.guild.invites.fetch();
    } catch (error) {
        console.warn(`⚠️  Cannot fetch invites for ${member.guild.name}: Missing "Manage Server" permission`);
        return;
    }
    
    const usedInvite = newInvites.find(invite => {
        const oldInvite = guildInvites.get(invite.code);
        return oldInvite && invite.uses > oldInvite.uses;
    });
    
    if (usedInvite) {
        const oldInviteData = guildInvites.get(usedInvite.code);
        const inviterId = oldInviteData?.inviter;
        
        guildInvites.set(usedInvite.code, {
            uses: usedInvite.uses,
            inviter: inviterId
        });
        
        if (inviterId) {
            const key = `${member.guild.id}-${inviterId}`;
            const currentCount = userInvites.get(key) || 0;
            const newCount = currentCount + 1;
            userInvites.set(key, newCount);
            
            giveaways.forEach((giveaway) => {
                if (giveaway.guildId === member.guild.id && giveaway.active && giveaway.participants.has(inviterId)) {
                    const participant = giveaway.participants.get(inviterId);
                    participant.inviteCount = newCount;
                    giveaway.participants.set(inviterId, participant);
                }
            });
            
            const inviterUser = await member.guild.members.fetch(inviterId).catch(() => null);
            console.log(`📨 ${member.user.tag} joined using invite from ${inviterUser?.user?.tag || inviterId} (Total: ${newCount})`);
        }
    }
});

client.on('messageCreate', async (message) => {
    if (message.author.bot) return;
    if (!message.content.startsWith('!')) return;

    const args = message.content.slice(1).trim().split(/ +/);
    const command = args.shift().toLowerCase();

    if (command === 'creategiveaway') {
        if (!message.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
            return message.reply('❌ You need "Manage Server" permission to create giveaways!');
        }

        if (args.length < 3) {
            return message.reply('❌ Usage: `!creategiveaway <prize> <duration_in_minutes> <required_invites> [role_name]`\n' +
                'Example: `!creategiveaway "Discord Nitro" 60 5 Participant`');
        }

        let prize = args[0];
        if (prize.startsWith('"')) {
            const endQuote = message.content.indexOf('"', message.content.indexOf('"') + 1);
            if (endQuote !== -1) {
                prize = message.content.substring(message.content.indexOf('"') + 1, endQuote);
                const remainingArgs = message.content.substring(endQuote + 1).trim().split(/ +/);
                args.splice(0, 1, ...remainingArgs.filter(a => a));
            }
        }

        const duration = parseInt(args[1]);
        const requiredInvites = parseInt(args[2]);
        const roleName = args.slice(3).join(' ') || 'Giveaway Participant';

        if (isNaN(duration) || duration <= 0) {
            return message.reply('❌ Duration must be a positive number (in minutes)!');
        }

        if (isNaN(requiredInvites) || requiredInvites < 0) {
            return message.reply('❌ Required invites must be a non-negative number!');
        }

        let role = message.guild.roles.cache.find(r => r.name === roleName);
        if (!role) {
            try {
                role = await message.guild.roles.create({
                    name: roleName,
                    color: 0x00AE86,
                    reason: 'Giveaway participant role'
                });
            } catch (error) {
                return message.reply('❌ Could not create role. Make sure I have "Manage Roles" permission!');
            }
        }

        const giveawayId = `giveaway-${Date.now()}`;
        const endTime = Date.now() + (duration * 60 * 1000);

        const embed = new EmbedBuilder()
            .setTitle('🎉 NEW GIVEAWAY! 🎉')
            .setDescription(`**Prize:** ${prize}`)
            .addFields(
                { name: '⏰ Duration', value: `${duration} minutes`, inline: true },
                { name: '📨 Required Invites', value: `${requiredInvites}`, inline: true },
                { name: '👥 Participants', value: '0', inline: true },
                { name: '🏷️ Participant Role', value: role.toString(), inline: false },
                { name: '⏳ Ends At', value: `<t:${Math.floor(endTime / 1000)}:R>`, inline: false }
            )
            .setColor(0x00AE86)
            .setFooter({ text: `Giveaway ID: ${giveawayId}` })
            .setTimestamp();

        const row = new ActionRowBuilder()
            .addComponents(
                new ButtonBuilder()
                    .setCustomId(`join_${giveawayId}`)
                    .setLabel('🎟️ Join Giveaway')
                    .setStyle(ButtonStyle.Success),
                new ButtonBuilder()
                    .setCustomId(`leave_${giveawayId}`)
                    .setLabel('❌ Leave Giveaway')
                    .setStyle(ButtonStyle.Danger)
            );

        const giveawayMessage = await message.channel.send({ embeds: [embed], components: [row] });

        giveaways.set(giveawayId, {
            prize,
            duration,
            requiredInvites,
            endTime,
            participants: new Map(),
            channelId: message.channel.id,
            messageId: giveawayMessage.id,
            guildId: message.guild.id,
            roleId: role.id,
            active: true
        });

        message.reply(`✅ Giveaway created successfully! ID: \`${giveawayId}\``);
    }

    if (command === 'endgiveaway') {
        if (!message.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
            return message.reply('❌ You need "Manage Server" permission to end giveaways!');
        }

        const giveawayId = args[0];
        if (!giveawayId) {
            return message.reply('❌ Usage: `!endgiveaway <giveaway_id>`');
        }

        const giveaway = giveaways.get(giveawayId);
        if (!giveaway) {
            return message.reply('❌ Giveaway not found!');
        }

        if (!giveaway.active) {
            return message.reply('❌ This giveaway has already ended!');
        }

        await endGiveaway(giveawayId, message.guild);
        message.reply('✅ Giveaway ended!');
    }

    if (command === 'listgiveaways') {
        const activeGiveaways = Array.from(giveaways.entries()).filter(([_, g]) => g.active && g.guildId === message.guild.id);

        if (activeGiveaways.length === 0) {
            return message.reply('📋 No active giveaways at the moment!');
        }

        const embed = new EmbedBuilder()
            .setTitle('📋 Active Giveaways')
            .setColor(0x00AE86)
            .setTimestamp();

        activeGiveaways.forEach(([id, giveaway]) => {
            embed.addFields({
                name: `🎁 ${giveaway.prize}`,
                value: `**ID:** \`${id}\`\n` +
                    `**Participants:** ${giveaway.participants.size}\n` +
                    `**Required Invites:** ${giveaway.requiredInvites}\n` +
                    `**Ends:** <t:${Math.floor(giveaway.endTime / 1000)}:R>`,
                inline: false
            });
        });

        message.reply({ embeds: [embed] });
    }

    if (command === 'leaderboard') {
        const giveawayId = args[0];
        
        if (!giveawayId) {
            return message.reply('❌ Usage: `!leaderboard <giveaway_id>`');
        }

        const giveaway = giveaways.get(giveawayId);
        if (!giveaway) {
            return message.reply('❌ Giveaway not found!');
        }

        const leaderboard = Array.from(giveaway.participants.entries())
            .sort((a, b) => b[1].inviteCount - a[1].inviteCount)
            .slice(0, 10);

        if (leaderboard.length === 0) {
            return message.reply('📊 No participants yet!');
        }

        const embed = new EmbedBuilder()
            .setTitle(`📊 Leaderboard: ${giveaway.prize}`)
            .setColor(0xFFD700)
            .setTimestamp();

        let description = '';
        for (let i = 0; i < leaderboard.length; i++) {
            const [userId, data] = leaderboard[i];
            const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`;
            description += `${medal} <@${userId}> - **${data.inviteCount}** invites\n`;
        }

        embed.setDescription(description);
        message.reply({ embeds: [embed] });
    }

    if (command === 'myinvites') {
        const giveawayId = args[0];
        
        if (!giveawayId) {
            const key = `${message.guild.id}-${message.author.id}`;
            const totalInvites = userInvites.get(key) || 0;
            return message.reply(`📨 You have **${totalInvites}** total invites in this server!`);
        }

        const giveaway = giveaways.get(giveawayId);
        if (!giveaway) {
            return message.reply('❌ Giveaway not found!');
        }

        const participant = giveaway.participants.get(message.author.id);
        if (!participant) {
            return message.reply('❌ You are not participating in this giveaway!');
        }

        const embed = new EmbedBuilder()
            .setTitle('📊 Your Giveaway Progress')
            .setDescription(`**Giveaway:** ${giveaway.prize}`)
            .addFields(
                { name: '📨 Your Invites', value: `${participant.inviteCount}`, inline: true },
                { name: '🎯 Required Invites', value: `${giveaway.requiredInvites}`, inline: true },
                { name: '✅ Qualified', value: participant.inviteCount >= giveaway.requiredInvites ? 'Yes' : 'No', inline: true },
                { name: '🔗 Your Invite Link', value: participant.inviteCode ? `https://discord.gg/${participant.inviteCode}` : 'Generating...', inline: false }
            )
            .setColor(0x00AE86)
            .setTimestamp();

        message.reply({ embeds: [embed] });
    }

    if (command === 'help') {
        const embed = new EmbedBuilder()
            .setTitle('🎉 Giveaway Bot Commands')
            .setDescription('Manage giveaways with invite tracking!')
            .addFields(
                { name: '!creategiveaway', value: '`!creategiveaway <prize> <duration_minutes> <required_invites> [role_name]`\nCreate a new giveaway (Admin only)', inline: false },
                { name: '!endgiveaway', value: '`!endgiveaway <giveaway_id>`\nEnd a giveaway early (Admin only)', inline: false },
                { name: '!listgiveaways', value: 'Show all active giveaways', inline: false },
                { name: '!leaderboard', value: '`!leaderboard <giveaway_id>`\nShow top participants', inline: false },
                { name: '!myinvites', value: '`!myinvites [giveaway_id]`\nCheck your invite count', inline: false },
                { name: '!panel', value: 'Display interactive control panel', inline: false },
                { name: 'Join Giveaway', value: 'Click the "🎟️ Join Giveaway" button on any giveaway message!', inline: false }
            )
            .setColor(0x00AE86)
            .setFooter({ text: 'Happy giveaway hosting!' })
            .setTimestamp();

        message.reply({ embeds: [embed] });
    }

    if (command === 'panel') {
        const embed = new EmbedBuilder()
            .setTitle('🎮 Giveaway Control Panel')
            .setDescription('Use the buttons below to interact with the giveaway system!')
            .setColor(0x5865F2)
            .setThumbnail(client.user.displayAvatarURL())
            .setTimestamp();

        const row1 = new ActionRowBuilder()
            .addComponents(
                new ButtonBuilder()
                    .setCustomId('panel_listgiveaways')
                    .setLabel('📋 Active Giveaways')
                    .setStyle(ButtonStyle.Primary),
                new ButtonBuilder()
                    .setCustomId('panel_myinvites')
                    .setLabel('📊 My Invites')
                    .setStyle(ButtonStyle.Success),
                new ButtonBuilder()
                    .setCustomId('panel_help')
                    .setLabel('❓ Help')
                    .setStyle(ButtonStyle.Secondary)
            );

        const row2 = new ActionRowBuilder()
            .addComponents(
                new ButtonBuilder()
                    .setCustomId('panel_create')
                    .setLabel('➕ Create Giveaway')
                    .setStyle(ButtonStyle.Success),
                new ButtonBuilder()
                    .setCustomId('panel_end')
                    .setLabel('🛑 End Giveaway')
                    .setStyle(ButtonStyle.Danger),
                new ButtonBuilder()
                    .setCustomId('panel_results')
                    .setLabel('🏆 Check Results')
                    .setStyle(ButtonStyle.Primary)
            );

        message.channel.send({ embeds: [embed], components: [row1, row2] });
    }
});

client.on('interactionCreate', async (interaction) => {
    if (!interaction.isButton()) return;

    const [action, giveawayId] = interaction.customId.split('_');

    if (action === 'panel') {
        const panelAction = giveawayId;

        if (panelAction === 'listgiveaways') {
            const activeGiveaways = Array.from(giveaways.entries()).filter(([_, g]) => g.active && g.guildId === interaction.guild.id);

            if (activeGiveaways.length === 0) {
                return interaction.reply({ content: '📋 No active giveaways at the moment!', ephemeral: true });
            }

            const embed = new EmbedBuilder()
                .setTitle('📋 Active Giveaways')
                .setColor(0x00AE86)
                .setTimestamp();

            activeGiveaways.forEach(([id, giveaway]) => {
                embed.addFields({
                    name: `🎁 ${giveaway.prize}`,
                    value: `**ID:** \`${id}\`\n` +
                        `**Participants:** ${giveaway.participants.size}\n` +
                        `**Required Invites:** ${giveaway.requiredInvites}\n` +
                        `**Ends:** <t:${Math.floor(giveaway.endTime / 1000)}:R>`,
                    inline: false
                });
            });

            return interaction.reply({ embeds: [embed], ephemeral: true });
        }

        if (panelAction === 'myinvites') {
            const key = `${interaction.guild.id}-${interaction.user.id}`;
            const totalInvites = userInvites.get(key) || 0;

            const userGiveaways = Array.from(giveaways.entries())
                .filter(([_, g]) => g.active && g.guildId === interaction.guild.id && g.participants.has(interaction.user.id));

            const embed = new EmbedBuilder()
                .setTitle('📊 Your Invite Stats')
                .setDescription(`**Total Server Invites:** ${totalInvites}`)
                .setColor(0x00AE86)
                .setTimestamp();

            if (userGiveaways.length > 0) {
                userGiveaways.forEach(([id, giveaway]) => {
                    const participant = giveaway.participants.get(interaction.user.id);
                    const qualified = participant.inviteCount >= giveaway.requiredInvites ? '✅' : '❌';
                    embed.addFields({
                        name: `${qualified} ${giveaway.prize}`,
                        value: `**Invites:** ${participant.inviteCount}/${giveaway.requiredInvites}\n` +
                            `**Link:** https://discord.gg/${participant.inviteCode}`,
                        inline: false
                    });
                });
            } else {
                embed.addFields({
                    name: 'No Active Participations',
                    value: 'Join a giveaway to start tracking your invites!',
                    inline: false
                });
            }

            return interaction.reply({ embeds: [embed], ephemeral: true });
        }

        if (panelAction === 'help') {
            const embed = new EmbedBuilder()
                .setTitle('🎉 Giveaway Bot Commands')
                .setDescription('Manage giveaways with invite tracking!')
                .addFields(
                    { name: '!creategiveaway', value: '`!creategiveaway <prize> <duration_minutes> <required_invites> [role_name]`\nCreate a new giveaway (Admin only)', inline: false },
                    { name: '!endgiveaway', value: '`!endgiveaway <giveaway_id>`\nEnd a giveaway early (Admin only)', inline: false },
                    { name: '!listgiveaways', value: 'Show all active giveaways', inline: false },
                    { name: '!leaderboard', value: '`!leaderboard <giveaway_id>`\nShow top participants', inline: false },
                    { name: '!myinvites', value: '`!myinvites [giveaway_id]`\nCheck your invite count', inline: false },
                    { name: '!panel', value: 'Display interactive control panel', inline: false },
                    { name: 'Join Giveaway', value: 'Click the "🎟️ Join Giveaway" button on any giveaway message!', inline: false }
                )
                .setColor(0x00AE86)
                .setFooter({ text: 'Happy giveaway hosting!' })
                .setTimestamp();

            return interaction.reply({ embeds: [embed], ephemeral: true });
        }

        if (panelAction === 'create') {
            if (!interaction.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
                return interaction.reply({ content: '❌ You need "Manage Server" permission to create giveaways!', ephemeral: true });
            }

            const modal = new ModalBuilder()
                .setCustomId('modal_create')
                .setTitle('Create a New Giveaway');

            const prizeInput = new TextInputBuilder()
                .setCustomId('prize')
                .setLabel('Giveaway Prize')
                .setPlaceholder('e.g., Discord Nitro, Premium Role, Gift Card')
                .setStyle(TextInputStyle.Short)
                .setRequired(true);

            const durationInput = new TextInputBuilder()
                .setCustomId('duration')
                .setLabel('Duration (in minutes)')
                .setPlaceholder('e.g., 60 for 1 hour, 1440 for 1 day')
                .setStyle(TextInputStyle.Short)
                .setRequired(true);

            const invitesInput = new TextInputBuilder()
                .setCustomId('invites')
                .setLabel('Required Invites to Qualify')
                .setPlaceholder('e.g., 5')
                .setStyle(TextInputStyle.Short)
                .setRequired(true);

            const roleInput = new TextInputBuilder()
                .setCustomId('role')
                .setLabel('Participant Role Name (Optional)')
                .setPlaceholder('e.g., Giveaway Participant')
                .setStyle(TextInputStyle.Short)
                .setRequired(false);

            const descriptionInput = new TextInputBuilder()
                .setCustomId('description')
                .setLabel('Giveaway Description (Optional)')
                .setPlaceholder('Add extra details about the giveaway...')
                .setStyle(TextInputStyle.Paragraph)
                .setRequired(false);

            const row1 = new ActionRowBuilder().addComponents(prizeInput);
            const row2 = new ActionRowBuilder().addComponents(durationInput);
            const row3 = new ActionRowBuilder().addComponents(invitesInput);
            const row4 = new ActionRowBuilder().addComponents(roleInput);
            const row5 = new ActionRowBuilder().addComponents(descriptionInput);

            modal.addComponents(row1, row2, row3, row4, row5);

            return interaction.showModal(modal);
        }

        if (panelAction === 'end') {
            if (!interaction.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
                return interaction.reply({ content: '❌ You need "Manage Server" permission to end giveaways!', ephemeral: true });
            }

            const activeGiveaways = Array.from(giveaways.entries()).filter(([_, g]) => g.active && g.guildId === interaction.guild.id);

            if (activeGiveaways.length === 0) {
                return interaction.reply({ content: '❌ No active giveaways to end!', ephemeral: true });
            }

            const modal = new ModalBuilder()
                .setCustomId('modal_end')
                .setTitle('End a Giveaway');

            const giveawayIdInput = new TextInputBuilder()
                .setCustomId('giveawayId')
                .setLabel('Giveaway ID')
                .setPlaceholder('Enter the giveaway ID to end')
                .setStyle(TextInputStyle.Short)
                .setRequired(true);

            const row1 = new ActionRowBuilder().addComponents(giveawayIdInput);
            modal.addComponents(row1);

            return interaction.showModal(modal);
        }

        if (panelAction === 'results') {
            if (!interaction.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
                return interaction.reply({ content: '❌ You need "Manage Server" permission to check results!', ephemeral: true });
            }

            const modal = new ModalBuilder()
                .setCustomId('modal_results')
                .setTitle('Check Giveaway Results');

            const giveawayIdInput = new TextInputBuilder()
                .setCustomId('giveawayId')
                .setLabel('Giveaway ID')
                .setPlaceholder('Enter the giveaway ID to check results')
                .setStyle(TextInputStyle.Short)
                .setRequired(true);

            const row1 = new ActionRowBuilder().addComponents(giveawayIdInput);
            modal.addComponents(row1);

            return interaction.showModal(modal);
        }
    }

    const giveaway = giveaways.get(giveawayId);

    if (!giveaway) {
        return interaction.reply({ content: '❌ This giveaway no longer exists!', ephemeral: true });
    }

    if (!giveaway.active) {
        return interaction.reply({ content: '❌ This giveaway has ended!', ephemeral: true });
    }

    if (action === 'join') {
        if (giveaway.participants.has(interaction.user.id)) {
            return interaction.reply({ content: '❌ You are already participating in this giveaway!', ephemeral: true });
        }

        try {
            const guild = await client.guilds.fetch(giveaway.guildId);
            const member = await guild.members.fetch(interaction.user.id);
            const role = await guild.roles.fetch(giveaway.roleId);

            if (role) {
                await member.roles.add(role);
            }

            let inviteCode = FALLBACK_INVITE_CODE;
            let isTemporaryInvite = false;

            try {
                const invite = await interaction.channel.createInvite({
                    maxAge: 0,
                    maxUses: 0,
                    unique: true,
                    reason: `Personal invite for ${interaction.user.tag} - Giveaway: ${giveaway.prize}`
                });
                inviteCode = invite.code;
                isTemporaryInvite = true;
                console.log(`✅ Created temporary invite for ${interaction.user.tag}: ${inviteCode}`);
            } catch (inviteError) {
                console.warn(`⚠️  Could not create temporary invite for ${interaction.user.tag}, using fallback: ${inviteError.message}`);
            }

            const guildInvites = inviteTracking.get(guild.id) || new Map();
            const existingInvite = guildInvites.get(inviteCode);
            
            if (!existingInvite || existingInvite.inviter !== interaction.user.id) {
                guildInvites.set(inviteCode, {
                    uses: existingInvite?.uses || 0,
                    inviter: interaction.user.id,
                    giveawayId: giveawayId
                });
                inviteTracking.set(guild.id, guildInvites);
            }

            const key = `${guild.id}-${interaction.user.id}`;
            const currentInvites = userInvites.get(key) || 0;

            giveaway.participants.set(interaction.user.id, {
                inviteCode: inviteCode,
                inviteCount: currentInvites,
                joinedAt: Date.now()
            });

            const channel = await guild.channels.fetch(giveaway.channelId);
            const message = await channel.messages.fetch(giveaway.messageId);
            
            if (!message.embeds || message.embeds.length === 0) {
                throw new Error('Giveaway message embed not found');
            }
            
            const updatedEmbed = EmbedBuilder.from(message.embeds[0])
                .setFields(
                    { name: '⏰ Duration', value: `${giveaway.duration} minutes`, inline: true },
                    { name: '📨 Required Invites', value: `${giveaway.requiredInvites}`, inline: true },
                    { name: '👥 Participants', value: `${giveaway.participants.size}`, inline: true },
                    { name: '🏷️ Participant Role', value: `<@&${giveaway.roleId}>`, inline: false },
                    { name: '⏳ Ends At', value: `<t:${Math.floor(giveaway.endTime / 1000)}:R>`, inline: false }
                );

            await message.edit({ embeds: [updatedEmbed], components: message.components });

            const inviteType = isTemporaryInvite ? 'personal' : 'shared';
            interaction.reply({
                content: `✅ You've joined the giveaway!\n🔗 **Your ${inviteType} invite link:** https://discord.gg/${inviteCode}\n📨 Share this link to earn entries!`,
                ephemeral: true
            });

        } catch (error) {
            console.error('Error joining giveaway:', error);
            interaction.reply({ content: '❌ An error occurred. Make sure I have proper permissions!', ephemeral: true });
        }
    }

    if (action === 'leave') {
        if (!giveaway.participants.has(interaction.user.id)) {
            return interaction.reply({ content: '❌ You are not participating in this giveaway!', ephemeral: true });
        }

        try {
            const guild = await client.guilds.fetch(giveaway.guildId);
            const member = await guild.members.fetch(interaction.user.id);
            const role = await guild.roles.fetch(giveaway.roleId);

            if (role) {
                await member.roles.remove(role);
            }

            const participant = giveaway.participants.get(interaction.user.id);
            if (participant.inviteCode && participant.inviteCode !== FALLBACK_INVITE_CODE) {
                try {
                    const invites = await guild.invites.fetch();
                    const invite = invites.find(inv => inv.code === participant.inviteCode);
                    if (invite) {
                        await invite.delete();
                    }
                } catch (error) {
                    console.warn(`⚠️  Cannot delete invite: Missing permissions`);
                }
            }

            giveaway.participants.delete(interaction.user.id);

            const channel = await guild.channels.fetch(giveaway.channelId);
            const message = await channel.messages.fetch(giveaway.messageId);
            
            if (!message.embeds || message.embeds.length === 0) {
                throw new Error('Giveaway message embed not found');
            }
            
            const updatedEmbed = EmbedBuilder.from(message.embeds[0])
                .setFields(
                    { name: '⏰ Duration', value: `${giveaway.duration} minutes`, inline: true },
                    { name: '📨 Required Invites', value: `${giveaway.requiredInvites}`, inline: true },
                    { name: '👥 Participants', value: `${giveaway.participants.size}`, inline: true },
                    { name: '🏷️ Participant Role', value: `<@&${giveaway.roleId}>`, inline: false },
                    { name: '⏳ Ends At', value: `<t:${Math.floor(giveaway.endTime / 1000)}:R>`, inline: false }
                );

            await message.edit({ embeds: [updatedEmbed], components: message.components });

            interaction.reply({ content: '✅ You have left the giveaway!', ephemeral: true });

        } catch (error) {
            console.error('Error leaving giveaway:', error);
            interaction.reply({ content: '❌ An error occurred while leaving the giveaway!', ephemeral: true });
        }
    }
});

client.on('interactionCreate', async (interaction) => {
    if (!interaction.isModalSubmit()) return;

    if (interaction.customId === 'modal_create') {
        const prize = interaction.fields.getTextInputValue('prize');
        const durationInput = interaction.fields.getTextInputValue('duration');
        const invitesInput = interaction.fields.getTextInputValue('invites');
        const roleName = interaction.fields.getTextInputValue('role') || 'Giveaway Participant';
        const description = interaction.fields.getTextInputValue('description') || '';

        const duration = parseInt(durationInput);
        const requiredInvites = parseInt(invitesInput);

        if (isNaN(duration) || duration <= 0) {
            return interaction.reply({ content: '❌ Duration must be a positive number (in minutes)!', ephemeral: true });
        }

        if (isNaN(requiredInvites) || requiredInvites < 0) {
            return interaction.reply({ content: '❌ Required invites must be a non-negative number!', ephemeral: true });
        }

        try {
            let role = interaction.guild.roles.cache.find(r => r.name === roleName);
            if (!role) {
                role = await interaction.guild.roles.create({
                    name: roleName,
                    color: 0x00AE86,
                    reason: 'Giveaway participant role'
                });
            }

            const giveawayId = `giveaway-${Date.now()}`;
            const endTime = Date.now() + (duration * 60 * 1000);

            const embed = new EmbedBuilder()
                .setTitle('🎉 NEW GIVEAWAY! 🎉')
                .setDescription(`**Prize:** ${prize}${description ? `\n\n${description}` : ''}`)
                .addFields(
                    { name: '⏰ Duration', value: `${duration} minutes`, inline: true },
                    { name: '📨 Required Invites', value: `${requiredInvites}`, inline: true },
                    { name: '👥 Participants', value: '0', inline: true },
                    { name: '🏷️ Participant Role', value: role.toString(), inline: false },
                    { name: '⏳ Ends At', value: `<t:${Math.floor(endTime / 1000)}:R>`, inline: false }
                )
                .setColor(0x00AE86)
                .setFooter({ text: `Giveaway ID: ${giveawayId}` })
                .setTimestamp();

            const row = new ActionRowBuilder()
                .addComponents(
                    new ButtonBuilder()
                        .setCustomId(`join_${giveawayId}`)
                        .setLabel('🎟️ Join Giveaway')
                        .setStyle(ButtonStyle.Success),
                    new ButtonBuilder()
                        .setCustomId(`leave_${giveawayId}`)
                        .setLabel('❌ Leave Giveaway')
                        .setStyle(ButtonStyle.Danger)
                );

            const giveawayMessage = await interaction.channel.send({ embeds: [embed], components: [row] });

            giveaways.set(giveawayId, {
                prize,
                duration,
                requiredInvites,
                endTime,
                participants: new Map(),
                channelId: interaction.channel.id,
                messageId: giveawayMessage.id,
                guildId: interaction.guild.id,
                roleId: role.id,
                active: true
            });

            interaction.reply({ content: `✅ Giveaway created successfully! ID: \`${giveawayId}\``, ephemeral: true });
        } catch (error) {
            console.error('Error creating giveaway:', error);
            interaction.reply({ content: '❌ Failed to create giveaway. Make sure I have "Manage Roles" permission!', ephemeral: true });
        }
    }

    if (interaction.customId === 'modal_end') {
        const giveawayId = interaction.fields.getTextInputValue('giveawayId').trim();
        const giveaway = giveaways.get(giveawayId);

        if (!giveaway) {
            return interaction.reply({ content: '❌ Giveaway not found!', ephemeral: true });
        }

        if (!giveaway.active) {
            return interaction.reply({ content: '❌ This giveaway has already ended!', ephemeral: true });
        }

        try {
            await endGiveaway(giveawayId, interaction.guild);
            interaction.reply({ content: '✅ Giveaway ended successfully!', ephemeral: true });
        } catch (error) {
            console.error('Error ending giveaway:', error);
            interaction.reply({ content: '❌ Failed to end giveaway!', ephemeral: true });
        }
    }

    if (interaction.customId === 'modal_results') {
        const giveawayId = interaction.fields.getTextInputValue('giveawayId').trim();
        const giveaway = giveaways.get(giveawayId);

        if (!giveaway) {
            return interaction.reply({ content: '❌ Giveaway not found!', ephemeral: true });
        }

        const qualifiedParticipants = Array.from(giveaway.participants.entries())
            .filter(([_, data]) => data.inviteCount >= giveaway.requiredInvites);

        const embed = new EmbedBuilder()
            .setTitle(`🏆 Results: ${giveaway.prize}`)
            .setColor(giveaway.active ? 0x00AE86 : 0xFF0000)
            .addFields(
                { name: '👥 Total Participants', value: `${giveaway.participants.size}`, inline: true },
                { name: '✅ Qualified Participants', value: `${qualifiedParticipants.length}`, inline: true },
                { name: '📨 Required Invites', value: `${giveaway.requiredInvites}`, inline: true },
                { name: '⏰ Status', value: giveaway.active ? '🟢 Active' : '🔴 Ended', inline: false }
            )
            .setFooter({ text: `Giveaway ID: ${giveawayId}` })
            .setTimestamp();

        if (!giveaway.active && qualifiedParticipants.length > 0) {
            embed.addFields({ name: '🎉 Winner', value: `Check the giveaway announcement in <#${giveaway.channelId}>`, inline: false });
        }

        if (qualifiedParticipants.length > 0) {
            const topParticipants = qualifiedParticipants
                .sort((a, b) => b[1].inviteCount - a[1].inviteCount)
                .slice(0, 5);
            
            let leaderboard = '';
            topParticipants.forEach(([userId, data], index) => {
                const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `${index + 1}.`;
                leaderboard += `${medal} <@${userId}> - **${data.inviteCount}** invites\n`;
            });

            embed.addFields({ name: '🏅 Top Qualified Participants', value: leaderboard, inline: false });
        }

        interaction.reply({ embeds: [embed], ephemeral: true });
    }
});

async function endGiveaway(giveawayId, guild) {
    const giveaway = giveaways.get(giveawayId);
    if (!giveaway || !giveaway.active) return;

    giveaway.active = false;

    const qualifiedParticipants = Array.from(giveaway.participants.entries())
        .filter(([_, data]) => data.inviteCount >= giveaway.requiredInvites);

    let winnerId = null;
    let winnerText = '';
    
    if (qualifiedParticipants.length === 0) {
        winnerText = '❌ No participants met the required invite count!';
    } else {
        [winnerId] = qualifiedParticipants[Math.floor(Math.random() * qualifiedParticipants.length)];
        winnerText = `🎉 Winner: <@${winnerId}>!`;
    }

    try {
        const channel = await guild.channels.fetch(giveaway.channelId);
        const message = await channel.messages.fetch(giveaway.messageId);

        const endEmbed = new EmbedBuilder()
            .setTitle('🎉 GIVEAWAY ENDED! 🎉')
            .setDescription(`**Prize:** ${giveaway.prize}\n\n${winnerText}`)
            .addFields(
                { name: '👥 Total Participants', value: `${giveaway.participants.size}`, inline: true },
                { name: '✅ Qualified Participants', value: `${qualifiedParticipants.length}`, inline: true },
                { name: '📨 Required Invites', value: `${giveaway.requiredInvites}`, inline: true }
            )
            .setColor(0xFF0000)
            .setFooter({ text: `Giveaway ID: ${giveawayId}` })
            .setTimestamp();

        await message.edit({ embeds: [endEmbed], components: [] });

        if (winnerId) {
            await channel.send(`🎊 Congratulations <@${winnerId}>! You won **${giveaway.prize}**! 🎊`);
        }

    } catch (error) {
        console.error('Error ending giveaway:', error);
    }
}

setInterval(() => {
    const now = Date.now();
    giveaways.forEach((giveaway, id) => {
        if (giveaway.active && giveaway.endTime <= now) {
            client.guilds.fetch(giveaway.guildId).then(guild => {
                endGiveaway(id, guild);
            });
        }
    });
}, 30000);

client.login(process.env.DISCORD_BOT_TOKEN);
