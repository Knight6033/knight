require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fs = require('fs').promises;
const path = require('path');
const session = require('express-session');
const fetch = require('node-fetch');
const googleOAuth = require('./oauth-setup');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true
}));
app.use(express.json());
app.use(express.static('.'));

// Session middleware
app.use(session({
    secret: process.env.SESSION_SECRET || 'chatbot-secret-key',
    resave: false,
    saveUninitialized: true,
    cookie: {
        secure: process.env.NODE_ENV === 'production',
        httpOnly: true,
        maxAge: 24 * 60 * 60 * 1000
    }
}));

// Initialize OAuth
googleOAuth.initialize();

// Data paths
const DATA_DIR = path.join(__dirname, 'user_data');

// Ensure data directory exists
async function initDataDirectory() {
    try {
        await fs.mkdir(DATA_DIR, { recursive: true });
        console.log('Data directory initialized');
    } catch (error) {
        console.error('Error initializing data directory:', error);
    }
}

// Get user data directory
function getUserDataDir(email) {
    const safeEmail = email.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();
    return path.join(DATA_DIR, safeEmail);
}

// User management middleware
async function ensureUserData(req, res, next) {
    if (!req.session.user) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    const userEmail = req.session.user.email;
    const userDataDir = getUserDataDir(userEmail);
    
    try {
        await fs.mkdir(userDataDir, { recursive: true });
        
        // Initialize user files
        const userFiles = [
            [path.join(userDataDir, 'Training.txt'), getDefaultTrainingTxt()],
            [path.join(userDataDir, 'PersonalMemory.json'), JSON.stringify(defaultMemoryData(req.session.user), null, 2)]
        ];
        
        for (const [filePath, defaultContent] of userFiles) {
            try {
                await fs.access(filePath);
            } catch {
                await fs.writeFile(filePath, defaultContent);
            }
        }
        
        req.userDataDir = userDataDir;
        req.user = req.session.user;
        next();
    } catch (error) {
        console.error('Error ensuring user data:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
}

// Default data functions
function getDefaultTrainingTxt() {
    return `[greeting]
patterns: Hi, Hello, Hey, Good morning, Good afternoon, Good evening
responses: Hello! How can I assist you today?, Hi there! I'm ready to help., Greetings! What would you like to know?
realtimeKeywords: 
requiresWebSearch: no
category: general
usageCount: 0

[farewell]
patterns: Bye, Goodbye, See you, Take care, I'm leaving now
responses: Goodbye! Have a wonderful day!, See you later! Feel free to return anytime., Take care! I'm here if you need me.
realtimeKeywords: 
requiresWebSearch: no
category: general
usageCount: 0

[weather]
patterns: What's the weather like?, How is the weather today?, Will it rain today?, Temperature today, Weather forecast
responses: Let me check the current weather conditions for you...
realtimeKeywords: weather, temperature, forecast, rain, sunny, cloudy, humidity, climate
requiresWebSearch: yes
category: weather
usageCount: 0

[news]
patterns: What's the latest news?, Current events, Breaking news, What's happening in the world?
responses: Let me find the latest news updates for you...
realtimeKeywords: news, breaking, headlines, current, latest, update, events, happening
requiresWebSearch: yes
category: news
usageCount: 0

[time]
patterns: What time is it?, What's the current time?, Tell me the time, Time please
responses: Let me check the current time for you...
realtimeKeywords: time, current time, clock, hour
requiresWebSearch: yes
category: time
usageCount: 0`;
}

function defaultMemoryData(user) {
    return {
        userName: user.name || 'Guest',
        botName: 'Knight',
        basicInfo: {
            email: user.email,
            picture: user.picture
        },
        preferences: {},
        relationships: {},
        importantFacts: {},
        memories: []
    };
}

// Parse Training.txt format
async function parseTrainingTxt(filePath) {
    try {
        const content = await fs.readFile(filePath, 'utf8');
        const intents = [];
        let currentIntent = null;
        
        const lines = content.split('\n');
        for (const line of lines) {
            if (line.startsWith('[') && line.endsWith(']')) {
                if (currentIntent) intents.push(currentIntent);
                currentIntent = {
                    tag: line.slice(1, -1),
                    patterns: [],
                    responses: [],
                    realtimeKeywords: [],
                    requiresWebSearch: false,
                    category: 'general',
                    usageCount: 0
                };
            } else if (currentIntent) {
                if (line.startsWith('patterns:')) {
                    currentIntent.patterns = line.replace('patterns:', '').split(',').map(p => p.trim()).filter(p => p);
                } else if (line.startsWith('responses:')) {
                    currentIntent.responses = line.replace('responses:', '').split(',').map(r => r.trim()).filter(r => r);
                } else if (line.startsWith('realtimeKeywords:')) {
                    const keywords = line.replace('realtimeKeywords:', '').trim();
                    currentIntent.realtimeKeywords = keywords ? keywords.split(',').map(k => k.trim()).filter(k => k) : [];
                } else if (line.startsWith('requiresWebSearch:')) {
                    currentIntent.requiresWebSearch = line.replace('requiresWebSearch:', '').trim().toLowerCase() === 'yes';
                } else if (line.startsWith('category:')) {
                    currentIntent.category = line.replace('category:', '').trim();
                } else if (line.startsWith('usageCount:')) {
                    currentIntent.usageCount = parseInt(line.replace('usageCount:', '').trim()) || 0;
                }
            }
        }
        
        if (currentIntent) intents.push(currentIntent);
        return intents;
    } catch (error) {
        console.error('Error parsing training file:', error);
        return [];
    }
}

// Real-time web search using DuckDuckGo and Wikipedia
async function realtimeWebSearch(query) {
    try {
        console.log('🔍 Performing web search for:', query);
        
        // Try DuckDuckGo Instant Answer API first
        const ddgUrl = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
        
        const ddgResponse = await fetch(ddgUrl);
        const ddgData = await ddgResponse.json();
        
        // Check for Abstract (summary)
        if (ddgData.AbstractText) {
            console.log('✅ Found DuckDuckGo abstract');
            return ddgData.AbstractText;
        }
        
        // Check for related topics
        if (ddgData.RelatedTopics && ddgData.RelatedTopics.length > 0) {
            console.log('✅ Found DuckDuckGo related topics');
            const firstTopic = ddgData.RelatedTopics[0];
            const text = typeof firstTopic === 'string' ? firstTopic : firstTopic.Text;
            if (text && text.trim().length > 0) {
                return text;
            }
        }
        
        // Try Wikipedia API for general knowledge
        const wikiUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(query.replace(/\s+/g, '_'))}`;
        
        try {
            const wikiResponse = await fetch(wikiUrl);
            
            if (wikiResponse.ok) {
                const wikiData = await wikiResponse.json();
                if (wikiData.extract) {
                    console.log('✅ Found Wikipedia extract');
                    return wikiData.extract;
                }
            }
        } catch (wikiError) {
            console.log('Wikipedia search failed, trying alternative...');
        }
        
        // If no results from either, provide a helpful response
        return `I searched for "${query}" but couldn't find specific real-time information. You might want to try a more specific query or check a specialized website.`;
    } catch (error) {
        console.error('Web search error:', error);
        return 'Sorry, I encountered an error while searching the web. Please try again.';
    }
}

// Enhanced chat processing that checks training data for web search requirements
async function processChatMessage(message, userDataDir, user) {
    const trainingFile = path.join(userDataDir, 'Training.txt');
    const memoryFile = path.join(userDataDir, 'PersonalMemory.json');
    
    let intents = [];
    let memoryData = { userName: 'Guest', botName: 'Knight' };
    
    try {
        intents = await parseTrainingTxt(trainingFile);
        const memoryContent = await fs.readFile(memoryFile, 'utf8');
        memoryData = JSON.parse(memoryContent);
    } catch (error) {
        console.error('Error loading data:', error);
    }
    
    const lowerMessage = message.toLowerCase().trim();
    console.log(`Processing message: "${message}"`);
    console.log(`Total intents: ${intents.length}`);
    
    // Check for identity questions
    if (lowerMessage.includes('who are you')) {
        return {
            response: `I am ${memoryData.botName || 'Knight'}, your personal AI assistant. How can I help you today?`
        };
    }
    
    if (lowerMessage.includes('who am i')) {
        return {
            response: `You are ${memoryData.userName || 'Guest'}. Nice to see you again!`
        };
    }
    
    // Check for personal information
    if (lowerMessage.includes('my name is')) {
        const name = message.split('my name is')[1].trim();
        if (name) {
            memoryData.userName = name;
            try {
                await fs.writeFile(memoryFile, JSON.stringify(memoryData, null, 2));
            } catch (error) {
                console.error('Error saving name:', error);
            }
            return {
                response: `Nice to meet you, ${name}! I'll remember your name.`,
                memory: true
            };
        }
    }
    
    // Check for bot name setting
    if (lowerMessage.includes('your name should be') || lowerMessage.includes('call yourself')) {
        const nameMatch = message.match(/should be (.+)$|call yourself (.+)$/i);
        const name = nameMatch ? (nameMatch[1] || nameMatch[2]).trim() : null;
        if (name) {
            memoryData.botName = name;
            try {
                await fs.writeFile(memoryFile, JSON.stringify(memoryData, null, 2));
            } catch (error) {
                console.error('Error saving bot name:', error);
            }
            return {
                response: `I'll remember to call myself ${name}!`,
                memory: true
            };
        }
    }
    
    // FIRST: Check for web search required intents (these have priority)
    for (const intent of intents) {
        console.log(`Checking intent: ${intent.tag}, requiresWebSearch: ${intent.requiresWebSearch}`);
        
        // Check if any pattern matches
        for (const pattern of intent.patterns) {
            const lowerPattern = pattern.toLowerCase();
            if (lowerMessage.includes(lowerPattern) || 
                lowerMessage === lowerPattern ||
                lowerPattern.includes(lowerMessage)) {
                
                console.log(`Matched pattern: ${pattern}`);
                
                // If this intent requires web search, perform it
                if (intent.requiresWebSearch) {
                    console.log(`Intent requires web search, performing search for: ${message}`);
                    
                    // Perform real-time web search
                    const searchResult = await realtimeWebSearch(message);
                    
                    // Update usage count in Training.txt
                    intent.usageCount++;
                    await updateTrainingTxtUsage(trainingFile, intent.tag, intent.usageCount);
                    
                    return {
                        response: searchResult,
                        intentUsed: intent.tag,
                        webSearch: true
                    };
                } else {
                    // Regular intent, return a response
                    intent.usageCount++;
                    await updateTrainingTxtUsage(trainingFile, intent.tag, intent.usageCount);
                    
                    const response = intent.responses[Math.floor(Math.random() * intent.responses.length)];
                    const personalizedResponse = response
                        .replace(/{username}/g, memoryData.userName || 'Guest')
                        .replace(/{botname}/g, memoryData.botName || 'Knight');
                    
                    return {
                        response: personalizedResponse,
                        intentUsed: intent.tag
                    };
                }
            }
        }
        
        // Also check real-time keywords for intents that require web search
        if (intent.requiresWebSearch && intent.realtimeKeywords && intent.realtimeKeywords.length > 0) {
            for (const keyword of intent.realtimeKeywords) {
                if (lowerMessage.includes(keyword.toLowerCase())) {
                    console.log(`Matched realtime keyword: ${keyword}`);
                    
                    const searchResult = await realtimeWebSearch(message);
                    
                    intent.usageCount++;
                    await updateTrainingTxtUsage(trainingFile, intent.tag, intent.usageCount);
                    
                    return { 
                        response: searchResult,
                        intentUsed: intent.tag,
                        webSearch: true 
                    };
                }
            }
        }
    }
    
    // SECOND: If no intent matched, check for general web search indicators
    const generalSearchKeywords = [
        'weather', 'forecast', 'temperature', 'humid', 'rain', 'sunny', 'cloudy',
        'news', 'headline', 'breaking', 'current event', 'latest',
        'time', 'clock', 'what time', 'current time',
        'who is', 'what is', 'how to', 'where is', 'when is',
        'definition of', 'define', 'meaning of',
        'stock', 'market', 'price of', 'crypto',
        'sport', 'score', 'game', 'match'
    ];
    
    for (const keyword of generalSearchKeywords) {
        if (lowerMessage.includes(keyword)) {
            console.log(`Matched general search keyword: ${keyword}, performing search`);
            const searchResult = await realtimeWebSearch(message);
            return {
                response: searchResult,
                webSearch: true
            };
        }
    }
    
    // THIRD: Try to match with intents (fallback for non-web search intents)
    let bestMatch = null;
    let bestConfidence = 0;
    
    for (const intent of intents) {
        // Skip intents that require web search (already handled above)
        if (intent.requiresWebSearch) continue;
        
        for (const pattern of intent.patterns) {
            const confidence = calculateConfidence(lowerMessage, pattern.toLowerCase());
            if (confidence > bestConfidence && confidence > 0.3) {
                bestConfidence = confidence;
                bestMatch = intent;
            }
        }
    }
    
    if (bestMatch) {
        // Update usage count
        bestMatch.usageCount++;
        await updateTrainingTxtUsage(trainingFile, bestMatch.tag, bestMatch.usageCount);
        
        // Get a random response
        const response = bestMatch.responses[Math.floor(Math.random() * bestMatch.responses.length)];
        const personalizedResponse = response
            .replace(/{username}/g, memoryData.userName || 'Guest')
            .replace(/{botname}/g, memoryData.botName || 'Knight');
        
        return {
            response: personalizedResponse,
            intentUsed: bestMatch.tag
        };
    }
    
    // FINAL: Default fallback with web search
    console.log('No match found, performing general web search');
    const searchResult = await realtimeWebSearch(message);
    return {
        response: `I'm not sure about that, but here's what I found: ${searchResult}`,
        webSearch: true
    };
}

function calculateConfidence(message, pattern) {
    const messageWords = message.split(' ');
    const patternWords = pattern.split(' ');
    
    let matches = 0;
    for (const mWord of messageWords) {
        for (const pWord of patternWords) {
            if (mWord === pWord) matches += 2;
            else if (mWord.includes(pWord) || pWord.includes(mWord)) matches += 1;
        }
    }
    
    return matches / Math.max(messageWords.length, patternWords.length);
}

async function updateTrainingTxtUsage(filePath, tag, usageCount) {
    try {
        let content = await fs.readFile(filePath, 'utf8');
        const lines = content.split('\n');
        
        let inIntent = false;
        for (let i = 0; i < lines.length; i++) {
            if (lines[i].trim() === `[${tag}]`) {
                inIntent = true;
            } else if (inIntent && lines[i].startsWith('usageCount:')) {
                lines[i] = `usageCount: ${usageCount}`;
                break;
            } else if (inIntent && lines[i].trim() === '' && lines[i + 1] && lines[i + 1].startsWith('[')) {
                break;
            }
        }
        
        await fs.writeFile(filePath, lines.join('\n'));
    } catch (error) {
        console.error('Error updating usage count:', error);
    }
}

// API Routes

// Google OAuth routes
app.get('/auth/google', (req, res) => {
    const authUrl = googleOAuth.getAuthUrl();
    if (authUrl) {
        res.redirect(authUrl);
    } else {
        // Mock authentication for development
        const mockUser = googleOAuth.getMockUserInfo();
        req.session.user = mockUser;
        res.redirect('/');
    }
});

app.get('/auth/google/callback', async (req, res) => {
    try {
        const { code } = req.query;
        
        if (!code) {
            // Mock callback for development
            const mockUser = googleOAuth.getMockUserInfo();
            req.session.user = mockUser;
            return res.redirect('/');
        }
        
        const tokens = await googleOAuth.getToken(code);
        const userInfo = await googleOAuth.getUserInfo(tokens);
        
        req.session.user = userInfo;
        res.redirect('/');
    } catch (error) {
        console.error('OAuth callback error:', error);
        res.status(500).send('Authentication failed');
    }
});

app.get('/auth/logout', (req, res) => {
    req.session.destroy();
    res.redirect('/');
});

app.get('/api/user', (req, res) => {
    if (req.session.user) {
        res.json(req.session.user);
    } else {
        res.status(401).json({ error: 'Not authenticated' });
    }
});

// Protected API routes
app.use('/api/*', ensureUserData);

// Chat endpoint
app.post('/api/chat', async (req, res) => {
    try {
        const { message } = req.body;
        
        if (!req.userDataDir) {
            return res.status(401).json({ error: 'Authentication required' });
        }
        
        const response = await processChatMessage(message, req.userDataDir, req.user);
        res.json(response);
    } catch (error) {
        console.error('Error processing chat:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get intents
app.get('/api/intents', async (req, res) => {
    try {
        if (!req.userDataDir) {
            return res.status(401).json({ error: 'Authentication required' });
        }
        
        const intents = await parseTrainingTxt(path.join(req.userDataDir, 'Training.txt'));
        res.json(intents);
    } catch (error) {
        console.error('Error getting intents:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Add new intent
app.post('/api/intents', async (req, res) => {
    try {
        const { tag, patterns, responses, requiresWebSearch, realtimeKeywords, category } = req.body;
        
        if (!req.userDataDir) {
            return res.status(401).json({ error: 'Authentication required' });
        }
        
        const trainingFile = path.join(req.userDataDir, 'Training.txt');
        
        let content = await fs.readFile(trainingFile, 'utf8');
        
        const newIntent = `\n\n[${tag}]
patterns: ${patterns.join(', ')}
responses: ${responses.join(', ')}
realtimeKeywords: ${(realtimeKeywords || []).join(', ')}
requiresWebSearch: ${requiresWebSearch ? 'yes' : 'no'}
category: ${category || 'general'}
usageCount: 0`;
        
        content += newIntent;
        await fs.writeFile(trainingFile, content);
        
        res.json({ success: true });
    } catch (error) {
        console.error('Error adding intent:', error);
        res.status(500).json({ success: false, error: 'Internal server error' });
    }
});

// Get memory
app.get('/api/memory', async (req, res) => {
    try {
        if (!req.userDataDir) {
            return res.status(401).json({ error: 'Authentication required' });
        }
        
        const memoryFile = path.join(req.userDataDir, 'PersonalMemory.json');
        const memory = JSON.parse(await fs.readFile(memoryFile, 'utf8'));
        res.json(memory);
    } catch (error) {
        console.error('Error getting memory:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Update memory
app.post('/api/memory/:key', async (req, res) => {
    try {
        const { key } = req.params;
        const { value } = req.body;
        
        if (!req.userDataDir) {
            return res.status(401).json({ error: 'Authentication required' });
        }
        
        const memoryFile = path.join(req.userDataDir, 'PersonalMemory.json');
        const memory = JSON.parse(await fs.readFile(memoryFile, 'utf8'));
        
        // Update nested paths like 'basicInfo.age'
        const keys = key.split('.');
        let current = memory;
        for (let i = 0; i < keys.length - 1; i++) {
            if (!current[keys[i]]) current[keys[i]] = {};
            current = current[keys[i]];
        }
        current[keys[keys.length - 1]] = value;
        
        await fs.writeFile(memoryFile, JSON.stringify(memory, null, 2));
        res.json({ success: true });
    } catch (error) {
        console.error('Error updating memory:', error);
        res.status(500).json({ success: false, error: 'Internal server error' });
    }
});

// Export user data
app.get('/api/export', async (req, res) => {
    try {
        if (!req.userDataDir) {
            return res.status(401).json({ error: 'Authentication required' });
        }
        
        const exportData = {};
        const files = await fs.readdir(req.userDataDir);
        
        for (const file of files) {
            if (file.endsWith('.json')) {
                const content = await fs.readFile(path.join(req.userDataDir, file), 'utf8');
                exportData[file] = JSON.parse(content);
            } else if (file.endsWith('.txt')) {
                const content = await fs.readFile(path.join(req.userDataDir, file), 'utf8');
                exportData[file] = content;
            }
        }
        
        const exportName = `knight-export-${req.user.email.replace(/[^a-zA-Z0-9]/g, '-')}-${Date.now()}.json`;
        
        res.setHeader('Content-Disposition', `attachment; filename="${exportName}"`);
        res.json(exportData);
    } catch (error) {
        console.error('Error exporting data:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Reset user data
app.post('/api/reset', async (req, res) => {
    try {
        if (!req.userDataDir) {
            return res.status(401).json({ error: 'Authentication required' });
        }
        
        const memoryFile = path.join(req.userDataDir, 'PersonalMemory.json');
        const memory = JSON.parse(await fs.readFile(memoryFile, 'utf8'));
        
        // Reset to default but keep user info
        const resetMemory = {
            ...defaultMemoryData(req.user),
            userName: memory.userName,
            botName: memory.botName
        };
        
        await fs.writeFile(memoryFile, JSON.stringify(resetMemory, null, 2));
        
        // Reset training file
        await fs.writeFile(path.join(req.userDataDir, 'Training.txt'), getDefaultTrainingTxt());
        
        res.json({ success: true });
    } catch (error) {
        console.error('Error resetting data:', error);
        res.status(500).json({ success: false, error: 'Internal server error' });
    }
});

// Serve frontend
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// Start server
async function startServer() {
    await initDataDirectory();
    
    app.listen(PORT, () => {
        console.log(`🤖 Knight Chatbot Server running at http://localhost:${PORT}`);
        console.log(`📁 User data directory: ${DATA_DIR}`);
        console.log(`🔐 Google OAuth: ${googleOAuth.initialized ? 'Enabled' : 'Mock mode (for development)'}`);
        console.log(`⚡ Press Ctrl+C to stop the server`);
    });
}

startServer().catch(console.error);