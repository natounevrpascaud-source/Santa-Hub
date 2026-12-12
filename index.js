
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

const fs = require('fs');
const crypto = require('crypto');

// ================================
// CONFIGURATION
// ================================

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

    const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));

    return {
      ...defaults,
      ...data
    };
  } catch (error) {
    console.error('Database error:', error);
    return defaults;
  }
}

let data = loadData();

function saveData() {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

// ================================
// WEBHOOK
// ================================

function sendWebhook(message) {
  const url = process.env.DISCORD_WEBHOOK_URL;

  if (!url) return;

  fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      username: 'Santa Hub',
      content: message
    })
  })
    .then(response => {
      if (!response.ok) {
        console.error('Webhook error:', response.status);
      }
    })
    .catch(error => {
      console.error('Webhook error:', error.message);
    });
}

// ================================
// HELPERS
// ================================

function makeKey() {
  return 'SANTA-' + crypto.randomBytes(8).toString('hex').toUpperCase();
}

function isAdmin(interaction) {
  return interaction.memberPermissions?.has(
    PermissionFlagsBits.Administrator
  );
}

function isBlacklisted(userId) {
  if (data.whitelist.includes(userId)) return false;
  return data.blacklist.includes(userId);
}

function hasBuyerRole(member) {
  if (!data.buyerRoleId) return false;
  return member.roles.cache.has(data.buyerRoleId);
}

function ensureStats(userId) {
  if (!data.stats[userId]) {
    data.stats[userId] = {
      redemptions: 0
    };
  }
}

// ================================
// SLASH COMMANDS
// ================================

const commands = [

  new SlashCommandBuilder()
    .setName('panel')
    .setDescription('Create the Santa Hub panel')
    .addStringOption(option =>
      option
        .setName('titre')
        .setDescription('Panel title')
        .setRequired(true)
    )
    .addStringOption(option =>
      option
        .setName('description')
        .setDescription('Panel description')
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName('setbuyerrole')
    .setDescription('Set the Buyer role')
    .addRoleOption(option =>
      option
        .setName('role')
        .setDescription('Buyer role')
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName('createkey')
    .setDescription('Create a new key'),

  new SlashCommandBuilder()
    .setName('freezekey')
    .setDescription('Freeze a key')
    .addStringOption(option =>
      option
        .setName('key')
        .setDescription('Key to freeze')
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName('unfreezekey')
    .setDescription('Unfreeze a key')
    .addStringOption(option =>
      option
        .setName('key')
        .setDescription('Key to unfreeze')
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName('blacklist')
    .setDescription('Blacklist a user')
    .addUserOption(option =>
      option
        .setName('user')
        .setDescription('User to blacklist')
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName('whitelist')
    .setDescription('Whitelist a user')
    .addUserOption(option =>
      option
        .setName('user')
        .setDescription('User to whitelist')
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName('listkeys')
    .setDescription('Show all keys')

].map(command => command.toJSON());

// ================================
// BOT READY
// ================================

client.once('ready', async () => {
  console.log(`Santa Hub online as ${client.user.tag}`);

  try {
    const rest = new REST({ version: '10' })
      .setToken(process.env.DISCORD_TOKEN);

    await rest.put(
      Routes.applicationCommands(client.user.id),
      { body: commands }
    );

    console.log('Slash commands registered!');
  } catch (error) {
    console.error('Command registration error:', error);
  }

  sendWebhook('🎅 **Santa Hub is now online!**');
});

// ================================
// INTERACTIONS
// ================================

client.on('interactionCreate', async interaction => {
  try {

    // ============================
    // SLASH COMMANDS
    // ============================

    if (interaction.isChatInputCommand()) {

      const command = interaction.commandName;

      // ADMIN CHECK
      if (command !== 'panel' && !isAdmin(interaction)) {
        return interaction.reply({
          content: '❌ You are not allowed to use this command.',
          ephemeral: true
        });
      }

      if (command === 'panel') {
        if (!isAdmin(interaction)) {
          return interaction.reply({
            content: '❌ Administrator permission required.',
            ephemeral: true
          });
        }

        const title = interaction.options.getString('titre');
        const description = interaction.options.getString('description');

        const embed = new EmbedBuilder()
          .setColor('#8B0000')
          .setTitle(title)
          .setDescription(description)
          .setFooter({ text: 'Santa Hub' });

        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId('redeem_key')
            .setLabel('Redeem Key')
            .setEmoji('🔑')
            .setStyle(ButtonStyle.Success),

          new ButtonBuilder()
            .setCustomId('get_script')
            .setLabel('Get Script')
            .setEmoji('📜')
            .setStyle(ButtonStyle.Primary),

          new ButtonBuilder()
            .setCustomId('my_stats')
            .setLabel('My Stats')
            .setEmoji('📊')
            .setStyle(ButtonStyle.Secondary),

          new ButtonBuilder()
            .setCustomId('reset_hwid')
            .setLabel('Reset HWID')
            .setEmoji('🔄')
            .setStyle(ButtonStyle.Danger)
        );

        await interaction.channel.send({
          embeds: [embed],
          components: [row]
        });

        return interaction.reply({
          content: '✅ Panel created successfully!',
          ephemeral: true
        });
      }

      if (command === 'setbuyerrole') {
        const role = interaction.options.getRole('role');

        data.buyerRoleId = role.id;
        saveData();

        sendWebhook(`🎭 Buyer role changed to ${role.name}`);

        return interaction.reply({
          content: `✅ Buyer role set to ${role}.`,
          ephemeral: true
        });
      }

      if (command === 'createkey') {
        const key = makeKey();

        data.keys[key] = {
          frozen: false,
          redeemedBy: null,
          createdAt: new Date().toISOString()
        };

        saveData();

        sendWebhook(`🔑 New key created: ${key}`);

        return interaction.reply({
          content: `🔑 Your new key:\n\`${key}\``,
          ephemeral: true
        });
      }

      if (command === 'freezekey') {
        const key = interaction.options.getString('key');

        if (!data.keys[key]) {
          return interaction.reply({
            content: '❌ Key not found.',
            ephemeral: true
          });
        }

        data.keys[key].frozen = true;
        saveData();

        sendWebhook(`🧊 Key frozen: ${key}`);

        return interaction.reply({
          content: '🧊 Key frozen successfully.',
          ephemeral: true
        });
      }

      if (command === 'unfreezekey') {
        const key = interaction.options.getString('key');

        if (!data.keys[key]) {
          return interaction.reply({
            content: '❌ Key not found.',
            ephemeral: true
          });
        }

        data.keys[key].frozen = false;
        saveData();

        sendWebhook(`🔥 Key unfrozen: ${key}`);

        return interaction.reply({
          content: '🔥 Key unfrozen successfully.',
          ephemeral: true
        });
      }

      if (command === 'blacklist') {
        const user = interaction.options.getUser('user');

        if (!data.blacklist.includes(user.id)) {
          data.blacklist.push(user.id);
        }

        data.whitelist = data.whitelist.filter(id => id !== user.id);

        saveData();

        sendWebhook(`🚫 User blacklisted: ${user.tag}`);

        return interaction.reply({
          content: `🚫 ${user.tag} has been blacklisted.`,
          ephemeral: true
        });
      }

      if (command === 'whitelist') {
        const user = interaction.options.getUser('user');

        if (!data.whitelist.includes(user.id)) {
          data.whitelist.push(user.id);
        }

        data.blacklist = data.blacklist.filter(id => id !== user.id);

        saveData();

        sendWebhook(`✅ User whitelisted: ${user.tag}`);

        return interaction.reply({
          content: `✅ ${user.tag} has been whitelisted.`,
          ephemeral: true
        });
      }

      if (command === 'listkeys') {
        const keys = Object.entries(data.keys);

        if (keys.length === 0) {
          return interaction.reply({
            content: 'No keys found.',
            ephemeral: true
          });
        }

        const list = keys.map(([key, info]) => {
          const status = info.frozen ? '🧊 Frozen' : '✅ Active';
          const redeemed = info.redeemedBy
            ? `Redeemed by ${info.redeemedBy}`
            : 'Not redeemed';

          return `\`${key}\` — ${status} — ${redeemed}`;
        });

        return interaction.reply({
          content: list.join('\n').slice(0, 1900),
          ephemeral: true
        });
      }
    }

    // ============================
    // BUTTONS
    // ============================

    if (interaction.isButton()) {

      if (interaction.customId === 'redeem_key') {
        const modal = new ModalBuilder()
          .setCustomId('redeem_modal')
          .setTitle('Redeem Santa Hub Key');

        const keyInput = new TextInputBuilder()
          .setCustomId('key_input')
          .setLabel('Enter your key')
          .setPlaceholder('SANTA-XXXXXXXX')
          .setStyle(TextInputStyle.Short)
          .setRequired(true);

        modal.addComponents(
          new ActionRowBuilder().addComponents(keyInput)
        );

        return interaction.showModal(modal);
      }

      if (isBlacklisted(interaction.user.id)) {
        return interaction.reply({
          content: '❌ You are not allowed to use Santa Hub.',
          ephemeral: true
        });
      }

      if (!hasBuyerRole(interaction.member)) {
        return interaction.reply({
          content: '❌ You need the Buyer role.',
          ephemeral: true
        });
      }

      if (interaction.customId === 'get_script') {
        return interaction.reply({
          content: '✅ Access confirmed. Game integration is not configured yet.',
          ephemeral: true
        });
      }

      if (interaction.customId === 'my_stats') {
        ensureStats(interaction.user.id);

        return interaction.reply({
          embeds: [
            new EmbedBuilder()
              .setColor('#8B0000')
              .setTitle('📊 Your Santa Hub Stats')
              .addFields({
                name: 'Key redemptions',
                value: String(data.stats[interaction.user.id].redemptions),
                inline: true
              })
          ],
          ephemeral: true
        });
      }

      if (interaction.customId === 'reset_hwid') {
        return interaction.reply({
          content: '⚙️ Device access management is not configured yet.',
          ephemeral: true
        });
      }
    }

    // ============================
    // REDEEM MODAL
    // ============================

    if (
      interaction.isModalSubmit() &&
      interaction.customId === 'redeem_modal'
    ) {
      const key = interaction.fields.getTextInputValue('key_input').trim();

      if (isBlacklisted(interaction.user.id)) {
        return interaction.reply({
          content: '❌ You are not allowed to redeem keys.',
          ephemeral: true
        });
      }

      const keyData = data.keys[key];

      if (!keyData) {
        return interaction.reply({
          content: '❌ Invalid key.',
          ephemeral: true
        });
      }

      if (keyData.frozen) {
        return interaction.reply({
          content: '🧊 This key is frozen.',
          ephemeral: true
        });
      }

      if (keyData.redeemedBy) {
        return interaction.reply({
          content: '❌ This key has already been redeemed.',
          ephemeral: true
        });
      }

      if (!data.buyerRoleId) {
        return interaction.reply({
          content: '❌ Buyer role has not been configured.',
          ephemeral: true
        });
      }

      const role = interaction.guild.roles.cache.get(data.buyerRoleId);

      if (!role) {
        return interaction.reply({
          content: '❌ Buyer role not found. Configure it again.',
          ephemeral: true
        });
      }

      const member = await interaction.guild.members.fetch(
        interaction.user.id
      );

      await member.roles.add(role);

      keyData.redeemedBy = interaction.user.id;

      ensureStats(interaction.user.id);
      data.stats[interaction.user.id].redemptions++;

      saveData();

      sendWebhook(
        `🎉 **Key redeemed!**\nUser: ${interaction.user.tag}\nKey: ${key}`
      );

      return interaction.reply({
        content: '🎉 Key successfully redeemed! You received the Buyer role.',
        ephemeral: true
      });
    }

  } catch (error) {
    console.error('Interaction error:', error);

    if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
      await interaction.reply({
        content: '❌ An error occurred. Please try again.',
        ephemeral: true
      }).catch(() => {});
    }
  }
});

// ================================
// START BOT
// ================================

if (!process.env.DISCORD_TOKEN) {
  console.error('❌ DISCORD_TOKEN is missing!');
  process.exit(1);
}

client.login(process.env.DISCORD_TOKEN);
