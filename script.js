// Chat Functions
async function sendMessage() {
    const input = document.getElementById('user-input');
    const message = input.value.trim();
    
    if (!message) return;
    
    // Add user message to chat
    addMessageToChat('user', message);
    input.value = '';
    input.focus();
    
    // Show search indicator for certain queries
    const searchKeywords = ['weather', 'news', 'time', 'what is', 'who is', 'how to', 'latest'];
    const isLikelySearch = searchKeywords.some(keyword => message.toLowerCase().includes(keyword));
    
    if (isLikelySearch) {
        document.getElementById('search-indicator').style.display = 'inline-flex';
        setTimeout(() => {
            document.getElementById('search-indicator').style.display = 'none';
        }, 3000);
    }
    
    try {
        // Send to server - server will decide based on training data if web search is needed
        const response = await fetch('/api/chat', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ message: message })
        });
        
        if (response.ok) {
            const data = await response.json();
            
            // Add bot response to chat
            if (data.response) {
                addMessageToChat('bot', data.response);
                
                // Show web search indicator if search was performed
                if (data.webSearch) {
                    const messageElement = document.querySelector('.message.bot:last-child .message-content');
                    if (messageElement) {
                        const searchBadge = document.createElement('span');
                        searchBadge.innerHTML = '<i class="fas fa-search" style="margin-left: 10px; color: var(--secondary-color); font-size: 12px;"></i> <small style="color: var(--gray-color);">Real-time search</small>';
                        messageElement.appendChild(searchBadge);
                    }
                }
            } else {
                addMessageToChat('bot', "I'm not sure how to respond to that.");
            }
        } else {
            addMessageToChat('bot', 'Error: Unable to get response from server.');
        }
    } catch (error) {
        console.error('Error sending message:', error);
        addMessageToChat('bot', 'Error: Could not send message. Please check your connection.');
    }
}

function handleKeyPress(event) {
    if (event.key === 'Enter') {
        sendMessage();
    }
}

function addMessageToChat(sender, message) {
    const chatMessages = document.getElementById('chat-messages');
    const messageDiv = document.createElement('div');
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    
    messageDiv.className = `message ${sender}`;
    messageDiv.innerHTML = `
        <div class="message-avatar">
            <i class="fas fa-${sender === 'user' ? 'user' : 'robot'}"></i>
        </div>
        <div class="message-content">
            <div class="message-header">
                <span class="message-sender">${sender === 'user' ? 'You' : 'Knight'}</span>
                <span class="message-time">${time}</span>
            </div>
            <p>${message}</p>
        </div>
    `;
    
    chatMessages.appendChild(messageDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

function clearChat() {
    if (confirm('Are you sure you want to clear all chat messages?')) {
        const chatMessages = document.getElementById('chat-messages');
        chatMessages.innerHTML = `
            <div class="message bot">
                <div class="message-avatar">
                    <i class="fas fa-robot"></i>
                </div>
                <div class="message-content">
                    <div class="message-header">
                        <span class="message-sender">Knight</span>
                        <span class="message-time">Just now</span>
                    </div>
                    <p>Hello! I'm Knight, your personal AI assistant. I can help you with:</p>
                    <ul style="margin-top: 10px; margin-left: 20px;">
                        <li>Real-time information (weather, news, time)</li>
                        <li>Personalized responses based on your memory</li>
                        <li>Web searches when needed (automatic)</li>
                    </ul>
                    <p style="margin-top: 10px;">Try asking about the weather or latest news!</p>
                </div>
            </div>
        `;
    }
}

// Tab Functions
function switchTab(tabName) {
    // Hide all tabs
    document.querySelectorAll('.tab-content').forEach(tab => {
        tab.classList.remove('active');
    });
    
    // Remove active from all menu items
    document.querySelectorAll('.menu-item').forEach(item => {
        item.classList.remove('active');
    });
    
    // Show selected tab
    document.getElementById(`${tabName}-tab`).classList.add('active');
    
    // Set active menu item
    document.querySelector(`.menu-item[onclick="switchTab('${tabName}')"]`).classList.add('active');
    
    // Load data for the tab
    switch(tabName) {
        case 'training':
            loadIntents();
            break;
        case 'memory':
            loadMemory();
            break;
        case 'settings':
            loadSettings();
            break;
    }
}

// Quick Actions
function quickAction(action) {
    const actions = {
        'whoami': 'Who am I?',
        'whoareyou': 'Who are you?',
        'weather': 'What\'s the weather like today?',
        'news': 'What\'s the latest news?',
        'time': 'What time is it?'
    };
    
    if (actions[action]) {
        const userInput = document.getElementById('user-input');
        userInput.value = actions[action];
        sendMessage();
    }
}

// Modal Functions
function closeModal(modalId) {
    document.getElementById(modalId).style.display = 'none';
}

function showAddIntentModal() {
    document.getElementById('add-intent-modal').style.display = 'flex';
}

function showAddMemoryModal() {
    document.getElementById('add-memory-modal').style.display = 'flex';
}

function showCommands() {
    document.getElementById('commands-modal').style.display = 'flex';
}

// Training Tab Functions
async function loadIntents() {
    try {
        const response = await fetch('/api/intents');
        if (response.ok) {
            const intents = await response.json();
            displayIntents(intents);
            updateTrainingStats(intents);
        } else {
            console.error('Failed to load intents');
            document.getElementById('intents-list').innerHTML = '<p>Failed to load intents. Please try again.</p>';
        }
    } catch (error) {
        console.error('Error loading intents:', error);
        document.getElementById('intents-list').innerHTML = '<p>Error loading intents. Please check your connection.</p>';
    }
}

function displayIntents(intents) {
    const intentsList = document.getElementById('intents-list');
    
    if (intents.length === 0) {
        intentsList.innerHTML = '<p>No intents found. Add your first intent!</p>';
        return;
    }
    
    intentsList.innerHTML = intents.map(intent => `
        <div class="intent-card">
            <div style="display: flex; justify-content: space-between; align-items: flex-start;">
                <h3 style="margin-bottom: 8px; color: var(--primary-color);">${intent.tag}</h3>
                <span style="background: ${intent.requiresWebSearch ? '#dcfce7' : '#f3f4f6'}; color: ${intent.requiresWebSearch ? '#166534' : '#6b7280'}; padding: 4px 8px; border-radius: 12px; font-size: 12px;">
                    ${intent.requiresWebSearch ? '🔍 Web Search' : '💬 Chat'}
                </span>
            </div>
            <div style="margin-bottom: 8px;">
                <strong>Patterns:</strong> ${intent.patterns.join(', ')}
            </div>
            <div style="margin-bottom: 8px;">
                <strong>Responses:</strong> ${intent.responses.join(', ')}
            </div>
            <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 10px;">
                <div style="font-size: 12px; color: var(--gray-color);">
                    Category: ${intent.category} | Usage: ${intent.usageCount} times
                    ${intent.realtimeKeywords && intent.realtimeKeywords.length > 0 ? 
                        ` | Keywords: ${intent.realtimeKeywords.join(', ')}` : ''}
                </div>
            </div>
        </div>
    `).join('');
}

function updateTrainingStats(intents) {
    const totalIntents = intents.length;
    const totalPatterns = intents.reduce((sum, intent) => sum + intent.patterns.length, 0);
    const totalResponses = intents.reduce((sum, intent) => sum + intent.responses.length, 0);
    const websearchIntents = intents.filter(intent => intent.requiresWebSearch).length;
    
    document.getElementById('total-intents').textContent = totalIntents;
    document.getElementById('total-patterns').textContent = totalPatterns;
    document.getElementById('total-responses').textContent = totalResponses;
    document.getElementById('websearch-intents').textContent = websearchIntents;
}

function searchIntents() {
    const searchTerm = document.getElementById('search-intents').value.toLowerCase();
    const intentCards = document.querySelectorAll('.intent-card');
    
    intentCards.forEach(card => {
        const text = card.textContent.toLowerCase();
        card.style.display = text.includes(searchTerm) ? 'block' : 'none';
    });
}

async function saveNewIntent() {
    const tag = document.getElementById('intent-tag').value.trim();
    const patterns = document.getElementById('intent-patterns').value.split(',').map(p => p.trim()).filter(p => p);
    const responses = document.getElementById('intent-responses').value.split(',').map(r => r.trim()).filter(r => r);
    const category = document.getElementById('intent-category').value;
    const requiresWebSearch = document.getElementById('requires-websearch').checked;
    const realtimeKeywords = document.getElementById('realtime-keywords').value.split(',').map(k => k.trim()).filter(k => k);
    
    if (!tag || patterns.length === 0 || responses.length === 0) {
        alert('Please fill in all required fields: Tag, Patterns, and Responses');
        return;
    }
    
    try {
        const response = await fetch('/api/intents', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                tag,
                patterns,
                responses,
                requiresWebSearch,
                realtimeKeywords,
                category
            })
        });
        
        if (response.ok) {
            alert('Intent saved successfully!');
            closeModal('add-intent-modal');
            loadIntents();
        } else {
            alert('Error saving intent');
        }
    } catch (error) {
        console.error('Error saving intent:', error);
        alert('Error saving intent');
    }
}

// Memory Tab Functions
async function loadMemory() {
    try {
        const response = await fetch('/api/memory');
        if (response.ok) {
            const memory = await response.json();
            displayMemory(memory);
        } else {
            console.error('Failed to load memory');
        }
    } catch (error) {
        console.error('Error loading memory:', error);
    }
}

function displayMemory(memory) {
    // Personal Information
    const personalInfoDiv = document.getElementById('personal-info');
    personalInfoDiv.innerHTML = `
        <div class="info-item">
            <strong>Name:</strong> ${memory.userName || 'Not set'}
        </div>
        <div class="info-item">
            <strong>Email:</strong> ${memory.basicInfo?.email || 'Not set'}
        </div>
        ${memory.basicInfo && Object.entries(memory.basicInfo)
            .filter(([key]) => key !== 'email' && key !== 'picture')
            .map(([key, value]) => `
                <div class="info-item">
                    <strong>${key}:</strong> ${value || 'Not set'}
                </div>
            `).join('')}
    `;
    
    // Relationships
    const relationshipsDiv = document.getElementById('relationships-list');
    relationshipsDiv.innerHTML = `
        ${memory.relationships && Object.keys(memory.relationships).length > 0 ? 
            Object.entries(memory.relationships).map(([relationship, name]) => `
                <div class="relationship-item">
                    <strong>${relationship}:</strong> ${name}
                </div>
            `).join('') : 
            '<p>No relationships saved yet.</p>'}
    `;
    
    // Preferences
    const preferencesDiv = document.getElementById('preferences-list');
    preferencesDiv.innerHTML = `
        ${memory.preferences && Object.keys(memory.preferences).length > 0 ? 
            Object.entries(memory.preferences).map(([key, value]) => `
                <div class="info-item">
                    <strong>${key}:</strong> ${value}
                </div>
            `).join('') : 
            '<p>No preferences saved yet.</p>'}
    `;
}

function changeMemoryType() {
    const type = document.getElementById('memory-type').value;
    document.getElementById('personal-memory-form').style.display = type === 'personal' ? 'block' : 'none';
    document.getElementById('relationship-memory-form').style.display = type === 'relationship' ? 'block' : 'none';
}

async function saveMemory() {
    const type = document.getElementById('memory-type').value;
    const value = document.getElementById('memory-value').value.trim();
    
    if (!value) {
        alert('Please enter a value');
        return;
    }
    
    let key = '';
    if (type === 'personal') {
        const infoType = document.getElementById('memory-key').value;
        key = `basicInfo.${infoType}`;
    } else if (type === 'relationship') {
        const relType = document.getElementById('relationship-type').value;
        key = `relationships.${relType}`;
    } else if (type === 'preference') {
        const prefName = prompt('Enter preference name (e.g., favorite_color):');
        if (!prefName) return;
        key = `preferences.${prefName}`;
    } else if (type === 'fact') {
        const factName = prompt('Enter fact name (e.g., important_date):');
        if (!factName) return;
        key = `importantFacts.${factName}`;
    }
    
    try {
        const response = await fetch(`/api/memory/${key}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ value })
        });
        
        if (response.ok) {
            alert('Memory saved successfully!');
            closeModal('add-memory-modal');
            loadMemory();
        } else {
            alert('Error saving memory');
        }
    } catch (error) {
        console.error('Error:', error);
        alert('Error saving memory');
    }
}

// Settings Tab Functions
function loadSettings() {
    // Load current settings if any
    document.getElementById('set-username').value = localStorage.getItem('userName') || '';
}

async function updateUserName() {
    const name = document.getElementById('set-username').value.trim();
    if (!name) {
        alert('Please enter your name');
        return;
    }
    
    try {
        const response = await fetch('/api/memory/userName', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ value: name })
        });
        
        if (response.ok) {
            alert('Name updated successfully!');
            localStorage.setItem('userName', name);
            // Update UI
            document.getElementById('username').textContent = name;
        } else {
            alert('Error updating name');
        }
    } catch (error) {
        console.error('Error updating name:', error);
        alert('Error updating name');
    }
}

async function updateBotName() {
    const name = document.getElementById('set-botname').value.trim();
    if (!name) {
        alert('Please enter bot name');
        return;
    }
    
    try {
        const response = await fetch('/api/memory/botName', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ value: name })
        });
        
        if (response.ok) {
            alert('Bot name updated successfully!');
            document.getElementById('botname').textContent = name;
        } else {
            alert('Error updating bot name');
        }
    } catch (error) {
        console.error('Error updating bot name:', error);
        alert('Error updating bot name');
    }
}

async function exportAllData() {
    try {
        const response = await fetch('/api/export');
        if (response.ok) {
            const data = await response.json();
            const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `knight-backup-${new Date().toISOString().split('T')[0]}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        } else {
            alert('Error exporting data');
        }
    } catch (error) {
        console.error('Error exporting data:', error);
        alert('Error exporting data');
    }
}

async function resetAllData() {
    if (confirm('Are you sure you want to reset all data? This will delete all your intents and memory!')) {
        try {
            const response = await fetch('/api/reset', { method: 'POST' });
            if (response.ok) {
                alert('Data reset successfully! Page will reload.');
                location.reload();
            } else {
                alert('Error resetting data');
            }
        } catch (error) {
            console.error('Error resetting data:', error);
            alert('Error resetting data');
        }
    }
}

// Setup function
function setupEventListeners() {
    // Focus on input when chat tab is active
    document.getElementById('user-input').focus();
    
    // Add event listeners for settings toggles
    const autolearnToggle = document.getElementById('autolearn-toggle');
    const websearchToggle = document.getElementById('websearch-toggle');
    const suggestionsToggle = document.getElementById('suggestions-toggle');
    
    if (autolearnToggle) {
        autolearnToggle.addEventListener('change', function() {
            localStorage.setItem('autoLearn', this.checked);
        });
        autolearnToggle.checked = localStorage.getItem('autoLearn') !== 'false';
    }
    
    if (websearchToggle) {
        websearchToggle.addEventListener('change', function() {
            localStorage.setItem('webSearch', this.checked);
        });
        websearchToggle.checked = localStorage.getItem('webSearch') !== 'false';
    }
    
    if (suggestionsToggle) {
        suggestionsToggle.addEventListener('change', function() {
            localStorage.setItem('suggestions', this.checked);
        });
        suggestionsToggle.checked = localStorage.getItem('suggestions') !== 'false';
    }
}

// Check authentication on page load
document.addEventListener('DOMContentLoaded', async () => {
    const isAuthenticated = await checkAuth();
    
    if (isAuthenticated) {
        // Initialize the application only if authenticated
        setupEventListeners();
        loadIntents();
        loadMemory();
        
        // Show welcome message
        setTimeout(() => {
            addMessageToChat('bot', "Welcome back! I'm ready to help you. I'll automatically search the web when needed based on my training.");
        }, 500);
    }
});