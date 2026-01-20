// Enhanced chatbot logic (can be used separately)
class WebChatbot {
    constructor() {
        this.intents = [];
        this.memory = {};
        this.userName = 'Guest';
        this.botName = 'Knight';
    }
    
    async initialize() {
        // Load data from files or APIs
        await this.loadData();
    }
    
    async loadData() {
        // This would load from your backend API
        // For now, using default data
        this.intents = this.getDefaultIntents();
        this.memory = this.getDefaultMemory();
    }
    
    getDefaultIntents() {
        return [
            {
                tag: 'greeting',
                patterns: ['Hi', 'Hello', 'Hey'],
                responses: ['Hello! How can I help you?'],
                category: 'general'
            }
            // Add more default intents as needed
        ];
    }
    
    getDefaultMemory() {
        return {
            userName: 'Guest',
            botName: 'Knight',
            basicInfo: {},
            relationships: {}
        };
    }
    
    async processMessage(message) {
        const lowerMessage = message.toLowerCase();
        
        // Check for identity questions
        if (lowerMessage.includes('who are you')) {
            return `I am ${this.botName}, your personal assistant!`;
        }
        
        if (lowerMessage.includes('who am i')) {
            return `You are ${this.userName}!`;
        }
        
        // Check for name setting
        if (lowerMessage.includes('my name is')) {
            const name = message.split('my name is')[1].trim();
            if (name) {
                this.userName = name;
                this.memory.userName = name;
                return `Nice to meet you, ${name}! I'll remember that.`;
            }
        }
        
        // Try to match with intents
        for (const intent of this.intents) {
            for (const pattern of intent.patterns) {
                if (lowerMessage.includes(pattern.toLowerCase())) {
                    const response = intent.responses[Math.floor(Math.random() * intent.responses.length)];
                    return response.replace(/{name}/g, this.userName).replace(/{botname}/g, this.botName);
                }
            }
        }
        
        return "I'm not sure how to respond to that. Could you try rephrasing?";
    }
    
    async addIntent(intent) {
        this.intents.push(intent);
        // Here you would save to backend
    }
    
    async updateMemory(key, value) {
        this.memory[key] = value;
        // Here you would save to backend
    }
}

// Export for use in other files
if (typeof module !== 'undefined' && module.exports) {
    module.exports = WebChatbot;
}