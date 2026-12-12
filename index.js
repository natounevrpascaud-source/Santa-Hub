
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
  TextInputStyle
} = require('discord.js');

const client = new Client({
  intents: [GatewayIntentBits.Guilds]
});

const commands = [
  new SlashCommandBuilder()
    .setName('panel')
    .setDescription('Créer un panel Santa Hub')
    .addStringOption(option =>
      option.setName('titre')
        .setDescription('Titre du panel')
        .setRequired(true))
    .addStringOption(option =>
      option.setName('description')
        .setDescription('Description du panel')
        .setRequired(true))
];

client.once('ready', async () => {
  console.log('🎅 Santa Hub est connecté !');

  const rest = new REST({ version: '10' })
    .setToken(process.env.DISCORD_TOKEN);

  await rest.put(
    Routes.applicationCommands(client.user.id),
    { body: commands.map(command => command.toJSON()) }
  );

  console.log('Commandes enregistrées !');
});

client.on('interactionCreate', async interaction => {

  if (interaction.isChatInputCommand()) {
    if (interaction.commandName === 'panel') {

      const title = interaction.options.getString('titre');
      const description = interaction.options.getString('description');

      const embed = new EmbedBuilder()
        .setTitle(title)
        .setDescription(description)
        .setColor('#B91C1C')
        .setFooter({ text: 'Santa Hub' });

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('redeem')
          .setLabel('Redeem Key')
          .setStyle(ButtonStyle.Success),

        new ButtonBuilder()
          .setCustomId('getscript')
          .setLabel('Get Script')
          .setStyle(ButtonStyle.Primary),

        new ButtonBuilder()
          .setCustomId('stats')
          .setLabel('My Stats')
          .setStyle(ButtonStyle.Secondary),

        new ButtonBuilder()
          .setCustomId('resethwid')
          .setLabel('Reset HWID')
          .setStyle(ButtonStyle.Danger)
      );

      await interaction.reply({
        embeds: [embed],
        components: [row]
      });
    }
  }

  if (interaction.isButton()) {

    if (interaction.customId === 'redeem') {
      const modal = new ModalBuilder()
        .setCustomId('redeem_modal')
        .setTitle('Santa Hub - Redeem Key');

      const keyInput = new TextInputBuilder()
        .setCustomId('key')
        .setLabel('Enter your key')
        .setStyle(TextInputStyle.Short)
        .setRequired(true);

      modal.addComponents(
        new ActionRowBuilder().addComponents(keyInput)
      );

      await interaction.showModal(modal);
    }

    if (interaction.customId === 'getscript') {
      await interaction.reply({
        content: '🔒 Le système de validation des clés sera ajouté à la prochaine étape.',
        ephemeral: true
      });
    }

    if (interaction.customId === 'stats') {
      await interaction.reply({
        content: '📊 Tes statistiques seront disponibles après activation de ta clé.',
        ephemeral: true
      });
    }

    if (interaction.customId === 'resethwid') {
      await interaction.reply({
        content: '🔄 Le système de réinitialisation sera ajouté à la prochaine étape.',
        ephemeral: true
      });
    }
  }

  if (interaction.isModalSubmit()) {
    if (interaction.customId === 'redeem_modal') {
      await interaction.reply({
        content: '🔑 Ta clé a été reçue. Le système de vérification sera ajouté à la prochaine étape.',
        ephemeral: true
      });
    }
  }
});

client.login(process.env.DISCORD_TOKEN);

