
const {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder,
  SlashCommandSubcommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  PermissionFlagsBits,
  AttachmentBuilder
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
    scripts: {},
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
      ...saved,
      keys: saved.keys || {},
      scripts: saved.scripts || {},
      blacklist: saved.blacklist || [],
      whitelist: saved.whitelist || [],
      stats: saved.stats || {}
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
  return 'SANTA-' +
    crypto.randomBytes(8).toString('hex').toUpperCase();
}

function makeScriptId() {
  return crypto.randomBytes(5).toString('hex');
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

function getScriptChoices() {
  return Object.entries(data.scripts).map(([id, script]) => ({
    name: script.name.slice(0, 100),
    value: id
  }));
}

// ================================
// SLASH COMMANDS
// ================================

const commands = [

  // PANEL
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

  // CREATE GROUP
  new SlashCommandBuilder()
    .setName('create')
    .setDescription('Create Santa Hub items')

    .addSubcommand(subcommand =>
      subcommand
        .setName('script')
        .setDescription('Create a new script')
        .addStringOption(option =>
          option
            .setName('name')
            .setDescription('Script name')
            .setRequired(true)
        )
        .addAttachmentOption(option =>
          option
            .setName('file')
            .setDescription('Upload your script file')
            .setRequired(true)
        )
    )

    .addSubcommand(subcommand =>
      subcommand
        .setName('key')
        .setDescription('Create a key for a user and script')
        .addUserOption(option =>
          option
            .setName('user')
            .setDescription('User who will receive the key')
            .setRequired(true)
        )
        .addStringOption(option =>
          option
            .setName('script')
            .setDescription('Choose a script')
            .setRequired(true)
            .setAutocomplete(true)
        )
    ),

  // BUYER ROLE
  new SlashCommandBuilder()
    .setName('setbuyerrole')
    .setDescription('Set the Buyer role')
    .addRoleOption(option =>
      option
        .setName('role')
        .setDescription('Buyer role')
        .setRequired(true)
    ),

  // FREEZE KEY
  new SlashCommandBuilder()
    .setName('freezekey')
    .setDescription('Freeze a key')
    .addStringOption(option =>
      option
        .setName('key')
        .setDescription('Key to freeze')
        .setRequired(true)
    ),

  // UNFREEZE KEY
  new SlashCommandBuilder()
    .setName('unfreezekey')
    .setDescription('Unfreeze a key')
    .addStringOption(option =>
      option
        .setName('key')
        .setDescription('Key to unfreeze')
        .setRequired(true)
    ),

  // BLACKLIST
  new SlashCommandBuilder()
    .setName('blacklist')
    .setDescription('Blacklist a user')
    .addUserOption(option =>
      option
        .setName('user')
        .setDescription('User to blacklist')
        .setRequired(true)
    ),

  // WHITELIST
  new SlashCommandBuilder()
    .setName('whitelist')
    .setDescription('Whitelist a user')
    .addUserOption(option =>
      option
        .setName('user')
        .setDescription('User to whitelist')
        .setRequired(true)
    ),

  // LIST KEYS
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
    // AUTOCOMPLETE
    // ============================

    if (interaction.isAutocomplete()) {
      if (
        interaction.commandName === 'create' &&
        interaction.options.getSubcommand() === 'key'
      ) {
        const focused = interaction.options.getFocused()
          .toLowerCase();

        const choices = getScriptChoices()
          .filter(script =>
            script.name.toLowerCase().includes(focused)
          )
          .slice(0, 25);

        return interaction.respond(choices);
      }

      return interaction.respond([]);
    }

    // ============================
    // SLASH COMMANDS
    // ============================

    if (interaction.isChatInputCommand()) {

      const command = interaction.commandName;

      if (!isAdmin(interaction)) {
        return interaction.reply({
          content: '❌ Administrator permission required.',
          ephemeral: true
        });
      }

      // ==========================
      // PANEL
      // ==========================

      if (command === 'panel') {
        await interaction.deferReply({ ephemeral: true });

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

        return interaction.editReply({
          content: '✅ Panel created successfully!'
        });
      }

      // ==========================
      // CREATE
      // ==========================

      if (command === 'create') {
        const subcommand = interaction.options.getSubcommand();

        // CREATE SCRIPT
        if (subcommand === 'script') {
          await interaction.deferReply({ ephemeral: true });

          const name = interaction.options.getString('name');
          const attachment = interaction.options.getAttachment('file');

          const extension = attachment.name
            .split('.')
            .pop()
            .toLowerCase();

          const allowedExtensions = ['lua', 'luau', 'txt'];

          if (!allowedExtensions.includes(extension)) {
            return interaction.editReply({
              content: '❌ Invalid file type. Upload a .lua, .luau or .txt file.'
            });
          }

          if (attachment.size > 8 * 1024 * 1024) {
            return interaction.editReply({
              content: '❌ File is too large. Maximum size: 8 MB.'
            });
          }

          const response = await fetch(attachment.url);

          if (!response.ok) {
            throw new Error('Unable to download the uploaded script.');
          }

          const buffer = Buffer.from(
            await response.arrayBuffer()
          );

          const id = makeScriptId();

          data.scripts[id] = {
            name,
            fileName: attachment.name,
            content: buffer.toString('base64'),
            createdBy: interaction.user.id,
            createdAt: new Date().toISOString()
          };

          saveData();

          sendWebhook(
            `📜 **New script created!**\nName: ${name}\nBy: ${interaction.user.tag}`
          );

          return interaction.editReply({
            content:
              `✅ Script created successfully!\n\n` +
              `**Name:** ${name}\n` +
              `**File:** ${attachment.name}\n` +
              `**Script ID:** \`${id}\``
          });
        }

        // CREATE KEY
        if (subcommand === 'key') {
          const user = interaction.options.getUser('user');
          const scriptId = interaction.options.getString('script');

          if (Object.keys(data.scripts).length === 0) {
            return interaction.reply({
              content: 'You need to create a Script with /create script',
              ephemeral: true
            });
          }

          const script = data.scripts[scriptId];

          if (!script) {
            return interaction.reply({
              content: '❌ Script not found. Please choose an existing script.',
              ephemeral: true
            });
          }

          const key = makeKey();

          data.keys[key] = {
            frozen: false,
            redeemedBy: null,
            userId: user.id,
            scriptId,
            createdAt: new Date().toISOString(),
            createdBy: interaction.user.id
          };

          saveData();

          sendWebhook(
            `🔑 **New key created!**\nUser: ${user.tag}\nScript: ${script.name}\nKey: ${key}`
          );

          return interaction.reply({
            content:
              `🔑 **Key created successfully!**\n\n` +
              `**User:** ${user}\n` +
              `**Script:** ${script.name}\n` +
              `**Key:** \`${key}\``,
            ephemeral: true
          });
        }
      }

      // ==========================
      // BUYER ROLE
      // ==========================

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

      // ==========================
      // FREEZE KEY
      // ==========================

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

      // ==========================
      // UNFREEZE KEY
      // ==========================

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

      // ==========================
      // BLACKLIST
      // ==========================

      if (command === 'blacklist') {
        const user = interaction.options.getUser('user');

        if (!data.blacklist.includes(user.id)) {
          data.blacklist.push(user.id);
        }

        data.whitelist = data.whitelist.filter(
          id => id !== user.id
        );

        saveData();

        sendWebhook(`🚫 User blacklisted: ${user.tag}`);

        return interaction.reply({
          content: `🚫 ${user.tag} has been blacklisted.`,
          ephemeral: true
        });
      }

      // ==========================
      // WHITELIST
      // ==========================

      if (command === 'whitelist') {
        const user = interaction.options.getUser('user');

        if (!data.whitelist.includes(user.id)) {
          data.whitelist.push(user.id);
        }

        data.blacklist = data.blacklist.filter(
          id => id !== user.id
        );

        saveData();

        sendWebhook(`✅ User whitelisted: ${user.tag}`);

        return interaction.reply({
          content: `✅ ${user.tag} has been whitelisted.`,
          ephemeral: true
        });
      }

      // ==========================
      // LIST KEYS
      // ==========================

      if (command === 'listkeys') {
        const keys = Object.entries(data.keys);

        if (keys.length === 0) {
          return interaction.reply({
            content: 'No keys found.',
            ephemeral: true
          });
        }

        const list = keys.map(([key, info]) => {
          const status = info.frozen
            ? '🧊 Frozen'
            : '✅ Active';

          const user = info.userId
            ? `<@${info.userId}>`
            : 'No user assigned';

          const script = data.scripts[info.scriptId]?.name
            || 'Unknown script';

          const redeemed = info.redeemedBy
            ? 'Redeemed'
            : 'Not redeemed';

          return (
            `🔑 \`${key}\`\n` +
            `User: ${user}\n` +
            `Script: ${script}\n` +
            `Status: ${status} — ${redeemed}`
          );
        });

        return interaction.reply({
          content: list.join('\n\n').slice(0, 1900),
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
        const userKeys = Object.values(data.keys).filter(key =>
          key.userId === interaction.user.id &&
          key.redeemedBy === interaction.user.id &&
          !key.frozen
        );

        if (userKeys.length === 0) {
          return interaction.reply({
            content: '❌ You do not have an active redeemed script key.',
            ephemeral: true
          });
        }

        const keyData = userKeys.find(key =>
          data.scripts[key.scriptId]
        );

        if (!keyData) {
          return interaction.reply({
            content: '❌ Your script could not be found.',
            ephemeral: true
          });
        }

        const script = data.scripts[keyData.scriptId];

        const fileBuffer = Buffer.from(
          script.content,
          'base64'
        );

        const file = new AttachmentBuilder(fileBuffer, {
          name: script.fileName
        });

        return interaction.reply({
          content: `📜 Here is your script: **${script.name}**`,
          files: [file],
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
                value: String(
                  data.stats[interaction.user.id].redemptions
                ),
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
      const key = interaction.fields
        .getTextInputValue('key_input')
        .trim();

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

      if (keyData.userId !== interaction.user.id) {
        return interaction.reply({
          content: '❌ This key is assigned to another user.',
          ephemeral: true
        });
      }

      if (!data.scripts[keyData.scriptId]) {
        return interaction.reply({
          content: '❌ The script linked to this key no longer exists.',
          ephemeral: true
        });
      }

      if (!data.buyerRoleId) {
        return interaction.reply({
          content: '❌ Buyer role has not been configured.',
          ephemeral: true
        });
      }

      const role = interaction.guild.roles.cache.get(
        data.buyerRoleId
      );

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
        `🎉 **Key redeemed!**\nUser: ${interaction.user.tag}\nScript: ${data.scripts[keyData.scriptId].name}\nKey: ${key}`
      );

      return interaction.reply({
        content:
          `🎉 Key successfully redeemed!\n` +
          `You received the Buyer role and access to **${data.scripts[keyData.scriptId].name}**.`,
        ephemeral: true
      });
    }

  } catch (error) {
    console.error('Interaction error:', error);

    if (interaction.isRepliable()) {
      const message = {
        content: `❌ An error occurred. Please try again.\nError code: \`${error.code || 'UNKNOWN'}\``,
        ephemeral: true
      };

      if (interaction.deferred) {
        await interaction.editReply(message).catch(() => {});
      } else if (!interaction.replied) {
        await interaction.reply(message).catch(() => {});
      }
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
