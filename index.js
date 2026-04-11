require('dotenv').config();
const { 
    Client, 
    GatewayIntentBits, 
    ContextMenuCommandBuilder, 
    ApplicationCommandType, 
    REST, 
    Routes,
    ApplicationIntegrationType,
    InteractionContextType
} = require('discord.js');

// Initialize the Discord Client
const client = new Client({ 
    intents: [
        GatewayIntentBits.Guilds, 
        GatewayIntentBits.GuildMessages, 
        GatewayIntentBits.MessageContent 
    ] 
});

// Define the Context Menu Command
const commands = [
    new ContextMenuCommandBuilder()
        .setName('Extract Gift')
        .setType(ApplicationCommandType.Message)
        .setIntegrationTypes([ApplicationIntegrationType.GuildInstall, ApplicationIntegrationType.UserInstall])
        .setContexts([InteractionContextType.Guild, InteractionContextType.BotDM, InteractionContextType.PrivateChannel])
].map(command => command.toJSON());

const rest = new REST({ version: '10' }).setToken(process.env.TOKEN);

/**
 * Registers the slash commands with Discord.
 * Uses Guild-specific registration if GUILD_ID is provided (instant update).
 * Otherwise, registers globally (can take up to an hour).
 */
async function registerCommands() {
    try {
        console.log('Started refreshing application (/) commands.');
        
        // 1. Always register Global commands (needed for User/Account Installs to work everywhere)
        await rest.put(
            Routes.applicationCommands(process.env.CLIENT_ID),
            { body: commands },
        );
        console.log('Successfully reloaded commands globally.');

        // 2. Optionally register Guild commands for instant testing in a specific server
        if (process.env.GUILD_ID && process.env.GUILD_ID !== 'YOUR_GUILD_ID_HERE') {
            await rest.put(
                Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID),
                { body: commands },
            );
            console.log(`Successfully reloaded commands for Guild: ${process.env.GUILD_ID}`);
        }
    } catch (error) {
        console.error('Error registering commands:', error);
    }
}

client.on('ready', () => {
    console.log(`Logged in as ${client.user.tag}!`);
    registerCommands();
});

// Handle Interactions
client.on('interactionCreate', async interaction => {
    // Only handle Message Context Menu commands
    if (!interaction.isMessageContextMenuCommand()) return;

    if (interaction.commandName === 'Extract Gift') {
        const message = interaction.targetMessage;
        
        // Collect all potential text sources within the message
        const textSources = [];
        
        // 1. Main message content
        if (message.content) textSources.push(message.content);
        
        // 2. Embeds (often where gifts are displayed)
        message.embeds.forEach(embed => {
            if (embed.title) textSources.push(embed.title);
            if (embed.description) textSources.push(embed.description);
            if (embed.url) textSources.push(embed.url);
            embed.fields?.forEach(field => {
                textSources.push(field.name, field.value);
            });
            if (embed.author?.name) textSources.push(embed.author.name);
            if (embed.footer?.text) textSources.push(embed.footer.text);
        });
        
        // 3. Components (like "Open Gift" buttons if they have a URL)
        message.components.forEach(row => {
            row.components.forEach(component => {
                // If it's a link button, it will have a URL
                if (component.url) textSources.push(component.url);
            });
        });

        const combinedText = textSources.join(' ');
        
        // Regex for Discord Gift links (Nitro gifts)
        const giftRegex = /(?:https?:\/\/)?(?:www\.)?(?:discord\.gift|discord\.com\/gifts|discordapp\.com\/gifts)\/[a-zA-Z0-9]+/gi;
        const matches = combinedText.match(giftRegex);

        if (matches && matches.length > 0) {
            // Remove duplicates and clean up links
            const uniqueLinks = [...new Set(matches)];

            // Send back the found links ephemerally (hidden)
            await interaction.reply({
                content: `### 🎁 Gift Links Found:\n${uniqueLinks.map(link => `- ${link}`).join('\n')}`,
                ephemeral: true
            });
        } else {
            // Inform the user if no links were found
            await interaction.reply({
                content: '❌ No Discord gift links were found in this message (checked content, embeds, and buttons).',
                ephemeral: true
            });
        }
    }
});

// Login to Discord
client.login(process.env.TOKEN).catch(err => {
    console.error('Failed to login:', err.message);
    process.exit(1);
});
