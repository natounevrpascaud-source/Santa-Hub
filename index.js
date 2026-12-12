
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

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers
  ]
});

const DATA_FILE = './santa-data.json';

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

    return {
      ...defaults,
      ...JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'))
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

function sendWebhook(message) {
  const url = process.env.DISCORD_WEBHOOK_URL;
  if (!url) return;

  fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: 'Santa Hub',
      content: message
    })
  }).catch(console.error);
}

function makeKey() {
  return 'SANTA-' + crypto.randomBytes(8).toString('hex').toUpperCase();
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
  return data.buyerRoleId &&
    member.roles.cache.has(data.buyerRoleId);
}

function ensureStats(userId) {
  if (!data.stats[userId]) {
    data.stats[userId] = { redemptions: 0 };
  }
}

function isExpired(keyData) {
  return keyData.expiresAt !== null &&
    keyData.expiresAt !== undefined &&
    Date.now() >= keyData.expiresAt;
}

function getDurationChoices() {
  return [
    { name: '1 Hour', value: '1h' },
    { name: '1 Day', value: '1d' },
    { name: '1 Week', value: '1w' },
    { name: '1 Month', value: '1m' },
    { name: '3 Months', value: '3m' },
    { name: '6 Months', value: '6m' },
    { name: '1 Year', value: '1y' },
    { name: 'Lifetime', value: 'lifetime' }
  ];
}

function calculateExpiry(duration) {
  const now = Date.now();

  const durations = {
    '1h': 60 * 60 * 1000,
    '1d': 24 * 60 * 60 * 1000,
    '1w': 7 * 24 * 60 * 60 * 1000,
    '1m': 30 * 24 * 60 * 60 * 1000,
    '3m': 90 * 24 * 60 * 60 * 1000,
    '6m': 180 * 24 * 60 * 60 * 1000,
    '1y': 365 * 24 * 60 * 60 * 1000
  };

  if (duration === 'lifetime') return null;
  return now + durations[duration];
}

function formatExpiry(timestamp) {
  if (timestamp === null) return 'Lifetime';
  return new Date(timestamp).toLocaleString('fr-FR');
}

const commands = [
  new SlashCommandBuilder()
    .setName('panel')
    .setDescription('Create the Santa Hub panel')
    .addStringOption(option =>
      option.setName('titre')
        .setDescription('Panel title')
        .setRequired(true))
    .addStringOption(option =>
      option.setName('description')
        .setDescription('Panel description')
        .setRequired(true)),

  new SlashCommandBuilder()
    .setName('create')
    .setDescription('Create Santa Hub items')
    .addSubcommand(sub =>
      sub.setName('script')
        .setDescription('Create a script')
        .addStringOption(option =>
          option.setName('name')
            .setDescription('Script name')
            .setRequired(true))
        .addAttachmentOption(option =>
          option.setName('file')
            .setDescription('Script file')
            .setRequired(true)))
    .addSubcommand(sub =>
      sub.setName('key')
        .setDescription('Create a key')
        .addUserOption(option =>
          option.setName('user')
            .setDescription('Key owner')
            .setRequired(true))
        .addStringOption(option =>
          option.setName('script')
            .setDescription('Script')
            .setRequired(true)
            .setAutocomplete(true))
        .addStringOption(option =>
          option.setName('duration')
            .setDescription('Key duration')
            .setRequired(true)
            .addChoices(...getDurationChoices()))),

  new SlashCommandBuilder()
    .setName('setbuyerrole')
    .setDescription('Set Buyer role')
    .addRoleOption(option =>
      option.setName('role')
        .setDescription('Buyer role')
        .setRequired(true)),

  new SlashCommandBuilder()
    .setName('freezekey')
    .setDescription('Freeze a key')
    .addStringOption(option =>
      option.setName('key')
        .setDescription('Key')
        .setRequired(true)),

  new SlashCommandBuilder()
    .setName('unfreezekey')
    .setDescription('Unfreeze a key')
    .addStringOption(option =>
      option.setName('key')
        .setDescription('Key')
        .setRequired(true)),

  new SlashCommandBuilder()
    .setName('blacklist')
    .setDescription('Blacklist user')
    .addUserOption(option =>
      option.setName('user')
        .setDescription('User')
        .setRequired(true)),

  new SlashCommandBuilder()
    .setName('whitelist')
    .setDescription('Whitelist user')
    .addUserOption(option =>
      option.setName('user')
        .setDescription('User')
        .setRequired(true)),

  new SlashCommandBuilder()
    .setName('listkeys')
    .setDescription('List all keys')
].map(command => command.toJSON());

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

client.on('interactionCreate', async interaction => {
  try {
    if (interaction.isAutocomplete()) {
      if (
        interaction.commandName === 'create' &&
        interaction.options.getSubcommand() === 'key'
      ) {
        const focused = interaction.options.getFocused().toLowerCase();

        const choices = Object.entries(data.scripts)
          .filter(([, script]) =>
            script.name.toLowerCase().includes(focused))
          .slice(0, 25)
          .map(([id, script]) => ({
            name: script.name.slice(0, 100),
            value: id
          }));

        return interaction.respond(choices);
      }

      return interaction.respond([]);
    }

    if (interaction.isChatInputCommand()) {
      const command = interaction.commandName;

      if (!isAdmin(interaction)) {
        return interaction.reply({
          content: '❌ Administrator permission required.',
          ephemeral: true
        });
      }

      if (command === 'panel') {
        await interaction.deferReply({ ephemeral: true });

        const embed = new EmbedBuilder()
          .setColor('#8B0000')
          .setTitle(interaction.options.getString('titre'))
          .setDescription(interaction.options.getString('description'))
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

        return interaction.editReply('✅ Panel created!');
      }

      if (command === 'create') {
        const sub = interaction.options.getSubcommand();

        if (sub === 'script') {
          await interaction.deferReply({ ephemeral: true });

          const name = interaction.options.getString('name');
          const attachment = interaction.options.getAttachment('file');

          const extension = attachment.name.split('.').pop().toLowerCase();

          if (!['lua', 'luau', 'txt'].includes(extension)) {
            return interaction.editReply('❌ Invalid file type.');
          }

          if (attachment.size > 8 * 1024 * 1024) {
            return interaction.editReply('❌ Maximum file size is 8 MB.');
          }

          const response = await fetch(attachment.url);
          if (!response.ok) throw new Error('Script download failed.');

          const buffer = Buffer.from(await response.arrayBuffer());
          const id = makeScriptId();

          data.scripts[id] = {
            name,
            fileName: attachment.name,
            content: buffer.toString('base64'),
            createdBy: interaction.user.id,
            createdAt: new Date().toISOString()
          };

          saveData();
          sendWebhook(`📜 New script: ${name}`);

          return interaction.editReply(
            `✅ Script created!\nName: **${name}**\nID: \`${id}\``
          );
        }

        if (sub === 'key') {
          if (Object.keys(data.scripts).length === 0) {
            return interaction.reply({
              content: 'You need to create a Script with /create script',
              ephemeral: true
            });
          }

          const user = interaction.options.getUser('user');
          const scriptId = interaction.options.getString('script');
          const duration = interaction.options.getString('duration');
          const script = data.scripts[scriptId];

          if (!script) {
            return interaction.reply({
              content: '❌ Script not found.',
              ephemeral: true
            });
          }

          const key = makeKey();
          const expiresAt = calculateExpiry(duration);

          data.keys[key] = {
            frozen: false,
            redeemedBy: null,
            userId: user.id,
            scriptId,
            duration,
            expiresAt,
            createdAt: new Date().toISOString(),
            createdBy: interaction.user.id,
            robloxUserId: null
          };

          saveData();

          sendWebhook(`🔑 Key created for ${user.tag}: ${key}`);

          return interaction.reply({
            content:
              `🔑 **Key created!**\n\n` +
              `User: ${user}\n` +
              `Script: **${script.name}**\n` +
              `Duration: **${duration}**\n` +
              `Expiration: **${formatExpiry(expiresAt)}**\n` +
              `Key: \`${key}\``,
            ephemeral: true
          });
        }
      }

      if (command === 'setbuyerrole') {
        const role = interaction.options.getRole('role');
        data.buyerRoleId = role.id;
        saveData();

        return interaction.reply({
          content: `✅ Buyer role set to ${role}.`,
          ephemeral: true
        });
      }

      if (command === 'freezekey' || command === 'unfreezekey') {
        const key = interaction.options.getString('key');

        if (!data.keys[key]) {
          return interaction.reply({
            content: '❌ Key not found.',
            ephemeral: true
          });
        }

        data.keys[key].frozen = command === 'freezekey';
        saveData();

        return interaction.reply({
          content: command === 'freezekey'
            ? '🧊 Key frozen.'
            : '🔥 Key unfrozen.',
          ephemeral: true
        });
      }

      if (command === 'blacklist' || command === 'whitelist') {
        const user = interaction.options.getUser('user');
        const target = command === 'blacklist'
          ? data.blacklist
          : data.whitelist;
        const opposite = command === 'blacklist'
          ? data.whitelist
          : data.blacklist;

        if (!target.includes(user.id)) target.push(user.id);

        const index = opposite.indexOf(user.id);
        if (index !== -1) opposite.splice(index, 1);

        saveData();

        return interaction.reply({
          content: `✅ ${user.tag} updated.`,
          ephemeral: true
        });
      }

      if (command === 'listkeys') {
        const entries = Object.entries(data.keys);

        if (!entries.length) {
          return interaction.reply({
            content: 'No keys found.',
            ephemeral: true
          });
        }

        const lines = entries.map(([key, info]) => {
          const status = info.frozen
            ? '🧊 Frozen'
            : isExpired(info)
              ? '⌛ Expired'
              : '✅ Active';

          const script = data.scripts[info.scriptId]?.name || 'Unknown';

          return (
            `🔑 \`${key}\`\n` +
            `User: <@${info.userId}>\n` +
            `Script: ${script}\n` +
            `Duration: ${info.duration || 'Lifetime'}\n` +
            `Expires: ${formatExpiry(info.expiresAt ?? null)}\n` +
            `Status: ${status}`
          );
        });

        return interaction.reply({
          content: lines.join('\n\n').slice(0, 1900),
          ephemeral: true
        });
      }
    }

    if (interaction.isButton()) {
      if (interaction.customId === 'redeem_key') {
        const modal = new ModalBuilder()
          .setCustomId('redeem_modal')
          .setTitle('Redeem Santa Hub Key');

        const input = new TextInputBuilder()
          .setCustomId('key_input')
          .setLabel('Enter your key')
          .setPlaceholder('SANTA-XXXXXXXX')
          .setStyle(TextInputStyle.Short)
          .setRequired(true);

        modal.addComponents(
          new ActionRowBuilder().addComponents(input)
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
        const keyData = Object.values(data.keys).find(key =>
          key.userId === interaction.user.id &&
          key.redeemedBy === interaction.user.id &&
          !key.frozen &&
          !isExpired(key)
        );

        if (!keyData) {
          return interaction.reply({
            content: '❌ No active script key found.',
            ephemeral: true
          });
        }

        return interaction.reply({
          content:
            '✅ Your key is active. Script access must be checked by your Roblox game server.',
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
                value: String(data.stats[interaction.user.id].redemptions)
              })
          ],
          ephemeral: true
        });
      }

      if (interaction.customId === 'reset_hwid') {
        return interaction.reply({
          content: '⚙️ Installation reset is not configured yet.',
          ephemeral: true
        });
      }
    }

    if (
      interaction.isModalSubmit() &&
      interaction.customId === 'redeem_modal'
    ) {
      const key = interaction.fields.getTextInputValue('key_input').trim();
      const keyData = data.keys[key];

      if (isBlacklisted(interaction.user.id)) {
        return interaction.reply({
          content: '❌ You are not allowed to redeem keys.',
          ephemeral: true
        });
      }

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

      if (isExpired(keyData)) {
        return interaction.reply({
          content: '⌛ This key has expired.',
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
          content: '❌ Script not found.',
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
          content: '❌ Buyer role not found.',
          ephemeral: true
        });
      }

      const member = await interaction.guild.members.fetch(interaction.user.id);
      await member.roles.add(role);

      keyData.redeemedBy = interaction.user.id;

      ensureStats(interaction.user.id);
      data.stats[interaction.user.id].redemptions++;

      saveData();

      sendWebhook(`🎉 Key redeemed by ${interaction.user.tag}`);

      return interaction.reply({
        content: `🎉 Key redeemed! Access to **${data.scripts[keyData.scriptId].name}** activated.`,
        ephemeral: true
      });
    }
  } catch (error) {
    console.error('Interaction error:', error);

    if (interaction.isRepliable()) {
      const message = {
        content: `❌ An error occurred.\nError code: \`${error.code || 'UNKNOWN'}\``,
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

if (!process.env.DISCORD_TOKEN) {
  console.error('❌ DISCORD_TOKEN is missing!');
  process.exit(1);
}

client.login(process.env.DISCORD_TOKEN);
