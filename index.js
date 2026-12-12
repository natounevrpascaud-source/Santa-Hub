
const {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  PermissionFlagsBits
} = require('discord.js');

const fs = require('node:fs');
const crypto = require('node:crypto');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers
  ]
});

const DATA_FILE = './santa-data.json';

// ================================
// DATABASE
// ================================

function loadData() {
  const defaults = {
    keys: {},
    blacklist: [],
    whitelist: [],
    buyerRoleId: null,
    stats: {}
  };

  try {
    if (!fs.existsSync(DATA_FILE)) {
      fs.writeFileSync(DATA_FILE, JSON.stringify(defaults, null, 2));
      return defaults;
    }

    const saved = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));

    return {
      ...defaults,
      ...saved
    };
  } catch (error) {
    console.error('Database loading error:', error);
    return defaults;
  }
}

let data = loadData();

function saveData() {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

// ================================
// DISCORD WEBHOOK
// ================================

async function sendWebhook(message) {
  const url = process.env.DISCORD_WEBHOOK_URL;

  if (!url) {
    console.log('Webhook not configured.');
    return;
  }

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        username: 'Santa Hub',
        content: message
      })
    });

    if (!response.ok) {
      console.error('Webhook error:', response.status);
    }
  } catch (error) {
    console.error('Webhook connection error:', error.message);
  }
}

// ================================
// HELPERS
// ================================

function makeKey() {
  return 'SANTA-' +
    crypto.randomBytes(8).toString('hex').toUpperCase();
}

function isAdmin(interaction) {
  return interaction.memberPermissions?.has(
    PermissionFlagsBits.Administrator
  );
}

function isBlacklisted(userId) {
  return data.blacklist.includes(userId) &&
    !data.whitelist.includes(userId);
}

function deniedEmbed() {
  return new EmbedBuilder()
    .setColor('#B91C1C')
    .setTitle('Access Denied')
    .setDescription("You don't have a key!");
}

async function hasBuyerRole(member) {
  if (!data.buyerRoleId) return false;

  return member.roles.cache.has(data.buyerRoleId);
}

function ensureStats(userId) {
  if (!data.stats[userId]) {
    data.stats[userId] = {
      redemptions: 0
    };
  }

  return data.stats[userId];
}

// ================================
// SLASH COMMANDS
// ================================

const commands = [
  new SlashCommandBuilder()
    .setName('panel')
    .setDescription('Create a Santa Hub panel')
    .addStringOption(option =>
      option.setName('titre')
        .setDescription('Panel title')
        .setRequired(true))
    .addStringOption(option =>
      option.setName('description')
        .setDescription('Panel description')
        .setRequired(true)),

  new SlashCommandBuilder()
    .setName('setbuyerrole')
    .setDescription('Set the Buyer role')
    .addRoleOption(option =>
      option.setName('role')
        .setDescription('Buyer role')
        .setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  new SlashCommandBuilder()
    .setName('createkey')
    .setDescription('Generate a new key')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  new SlashCommandBuilder()
    .setName('freezekey')
    .setDescription('Freeze a key')
    .addStringOption(option =>
      option.setName('key')
        .setDescription('Key to freeze')
        .setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  new SlashCommandBuilder()
    .setName('unfreezekey')
    .setDescription('Unfreeze a key')
    .addStringOption(option =>
      option.setName('key')
        .setDescription('Key to unfreeze')
        .setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  new SlashCommandBuilder()
    .setName('blacklist')
    .setDescription('Blacklist a user')
    .addUserOption(option =>
      option.setName('user')
        .setDescription('User to blacklist')
        .setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  new SlashCommandBuilder()
    .setName('whitelist')
    .setDescription('Whitelist a user')
    .addUserOption(option =>
      option.setName('user')
        .setDescription('User to whitelist')
        .setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  new SlashCommandBuilder()
    .setName('listkeys')
    .setDescription('List created keys')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
];

// ================================
// BOT READY
// ================================

client.once('ready', async () => {
  console.log(`Santa Hub connected as ${client.user.tag}`);

  const rest = new REST({ version: '10' })
    .setToken(process.env.DISCORD_TOKEN);

  try {
    await rest.put(
      Routes.applicationCommands(client.user.id),
      {
        body: commands.map(command => command.toJSON())
      }
    );

    console.log('Santa Hub commands registered!');

    await sendWebhook('🎅 **Santa Hub is now online!**');
  } catch (error) {
    console.error('Command registration error:', error);
  }
});

// ================================
// INTERACTIONS
// ================================

client.on('interactionCreate', async interaction => {
  try {

    // --------------------------------
    // SLASH COMMANDS
    // --------------------------------

    if (interaction.isChatInputCommand()) {

      // PANEL
      if (interaction.commandName === 'panel') {
        const title = interaction.options.getString('titre');
        const description = interaction.options.getString('description');

        const embed = new EmbedBuilder()
          .setColor('#B91C1C')
          .setTitle(title)
          .setDescription(description)
          .setFooter({ text: 'Santa Hub' });

        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId('redeem')
            .setLabel('Redeem Key')
            .setEmoji('🔑')
            .setStyle(ButtonStyle.Success),

          new ButtonBuilder()
            .setCustomId('getscript')
            .setLabel('Get Script')
            .setEmoji('📜')
            .setStyle(ButtonStyle.Primary),

          new ButtonBuilder()
            .setCustomId('stats')
            .setLabel('My Stats')
            .setEmoji('📊')
            .setStyle(ButtonStyle.Secondary),

          new ButtonBuilder()
            .setCustomId('resethwid')
            .setLabel('Reset HWID')
            .setEmoji('🔄')
            .setStyle(ButtonStyle.Danger)
        );

        await interaction.channel.send({
          embeds: [embed],
          components: [row]
        });

        return interaction.reply({
          content: 'Panel created successfully!',
          ephemeral: true
        });
      }

      // ADMIN COMMANDS
      if (!isAdmin(interaction)) {
        return interaction.reply({
          content: 'You do not have permission.',
          ephemeral: true
        });
      }

      // SET BUYER ROLE
      if (interaction.commandName === 'setbuyerrole') {
        const role = interaction.options.getRole('role');

        data.buyerRoleId = role.id;
        saveData();

        await sendWebhook(
          `🏆 **Buyer role updated**\nNew role: ${role.name}`
        );

        return interaction.reply({
          content: `Buyer role set to ${role.name}.`,
          ephemeral: true
        });
      }

      // CREATE KEY
      if (interaction.commandName === 'createkey') {
        const key = makeKey();

        data.keys[key] = {
          frozen: false,
          redeemedBy: null,
          createdAt: new Date().toISOString()
        };

        saveData();

        await sendWebhook(
          `🔑 **New key created**\nCreated by: ${interaction.user.tag}`
        );

        return interaction.reply({
          content: `Your new key:\n\`${key}\``,
          ephemeral: true
        });
      }

      // FREEZE KEY
      if (interaction.commandName === 'freezekey') {
        const key = interaction.options
          .getString('key')
          .trim()
          .toUpperCase();

        if (!data.keys[key]) {
          return interaction.reply({
            content: 'Key not found.',
            ephemeral: true
          });
        }

        data.keys[key].frozen = true;
        saveData();

        await sendWebhook('❄️ **A key has been frozen.**');

        return interaction.reply({
          content: 'Key frozen successfully.',
          ephemeral: true
        });
      }

      // UNFREEZE KEY
      if (interaction.commandName === 'unfreezekey') {
        const key = interaction.options
          .getString('key')
          .trim()
          .toUpperCase();

        if (!data.keys[key]) {
          return interaction.reply({
            content: 'Key not found.',
            ephemeral: true
          });
        }

        data.keys[key].frozen = false;
        saveData();

        await sendWebhook('🔓 **A key has been unfrozen.**');

        return interaction.reply({
          content: 'Key unfrozen successfully.',
          ephemeral: true
        });
      }

      // BLACKLIST
      if (interaction.commandName === 'blacklist') {
        const user = interaction.options.getUser('user');

        data.whitelist = data.whitelist.filter(id => id !== user.id);

        if (!data.blacklist.includes(user.id)) {
          data.blacklist.push(user.id);
        }

        saveData();

        await sendWebhook(
          `🚫 **User blacklisted**\nUser: ${user.tag}`
        );

        return interaction.reply({
          content: `${user.tag} has been blacklisted.`,
          ephemeral: true
        });
      }

      // WHITELIST
      if (interaction.commandName === 'whitelist') {
        const user = interaction.options.getUser('user');

        data.blacklist = data.blacklist.filter(id => id !== user.id);

        if (!data.whitelist.includes(user.id)) {
          data.whitelist.push(user.id);
        }

        saveData();

        await sendWebhook(
          `✅ **User whitelisted**\nUser: ${user.tag}`
        );

        return interaction.reply({
          content: `${user.tag} has been whitelisted.`,
          ephemeral: true
        });
      }

      // LIST KEYS
      if (interaction.commandName === 'listkeys') {
        const entries = Object.entries(data.keys);

        if (entries.length === 0) {
          return interaction.reply({
            content: 'No keys have been created.',
            ephemeral: true
          });
        }

        const lines = entries.slice(0, 20).map(([key, info]) => {
          const status = info.frozen
            ? 'Frozen'
            : info.redeemedBy
              ? 'Redeemed'
              : 'Available';

          return `\`${key}\` — ${status}`;
        });

        return interaction.reply({
          content: lines.join('\n'),
          ephemeral: true
        });
      }
    }

    // --------------------------------
    // BUTTONS
    // --------------------------------

    if (interaction.isButton()) {

      // REDEEM KEY
      if (interaction.customId === 'redeem') {
        const modal = new ModalBuilder()
          .setCustomId('redeem_modal')
          .setTitle('Santa Hub - Redeem Key');

        const keyInput = new TextInputBuilder()
          .setCustomId('key')
          .setLabel('Enter your key')
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
          .setMaxLength(100);

        modal.addComponents(
          new ActionRowBuilder().addComponents(keyInput)
        );

        return interaction.showModal(modal);
      }

      if (isBlacklisted(interaction.user.id)) {
        return interaction.reply({
          embeds: [deniedEmbed()],
          ephemeral: true
        });
      }

      const member = await interaction.guild.members.fetch(
        interaction.user.id
      );

      if (!(await hasBuyerRole(member))) {
        return interaction.reply({
          embeds: [deniedEmbed()],
          ephemeral: true
        });
      }

      // GET SCRIPT
      if (interaction.customId === 'getscript') {
        return interaction.reply({
          content: '✅ Access confirmed. Game integration is not configured yet.',
          ephemeral: true
        });
      }

      // MY STATS
      if (interaction.customId === 'stats') {
        const stats = ensureStats(interaction.user.id);

        return interaction.reply({
          content:
            `📊 **My Stats**\n` +
            `Keys redeemed: ${stats.redemptions}`,
          ephemeral: true
        });
      }

      // RESET ACCESS
      if (interaction.customId === 'resethwid') {
        return interaction.reply({
          content: 'Device access management is not configured yet.',
          ephemeral: true
        });
      }
    }

    // --------------------------------
    // REDEEM MODAL
    // --------------------------------

    if (
      interaction.isModalSubmit() &&
      interaction.customId === 'redeem_modal'
    ) {
      const key = interaction.fields
        .getTextInputValue('key')
        .trim()
        .toUpperCase();

      if (isBlacklisted(interaction.user.id)) {
        return interaction.reply({
          embeds: [deniedEmbed()],
          ephemeral: true
        });
      }

      const keyInfo = data.keys[key];

      if (!keyInfo || keyInfo.frozen || keyInfo.redeemedBy) {
        return interaction.reply({
          content: 'Invalid, frozen, or already used key.',
          ephemeral: true
        });
      }

      if (!data.buyerRoleId) {
        return interaction.reply({
          content: 'Buyer role has not been configured.',
          ephemeral: true
        });
      }

      const member = await interaction.guild.members.fetch(
        interaction.user.id
      );

      const role = await interaction.guild.roles.fetch(
        data.buyerRoleId
      );

      if (!role) {
        return interaction.reply({
          content: 'Buyer role could not be found.',
          ephemeral: true
        });
      }

      if (!member.roles.cache.has(role.id)) {
        await member.roles.add(role);
      }

      keyInfo.redeemedBy = interaction.user.id;

      const stats = ensureStats(interaction.user.id);
      stats.redemptions += 1;

      saveData();

      await sendWebhook(
        `🔑 **Key redeemed successfully**\nUser: ${interaction.user.tag}`
      );

      return interaction.reply({
        content: 'Key redeemed successfully! Buyer access granted.',
        ephemeral: true
      });
    }

  } catch (error) {
    console.error('Interaction error:', error);

    if (interaction.isRepliable() &&
        !interaction.replied &&
        !interaction.deferred) {
      await interaction.reply({
        content: 'An error occurred. Please try again later.',
        ephemeral: true
      }).catch(() => {});
    }
  }
});

// ================================
// LOGIN
// ================================

if (!process.env.DISCORD_TOKEN) {
  console.error('Missing DISCORD_TOKEN secret!');
  process.exit(1);
}

client.login(process.env.DISCORD_TOKEN);
