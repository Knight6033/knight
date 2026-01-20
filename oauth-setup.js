const { google } = require('googleapis');
const fs = require('fs').promises;
const path = require('path');

class GoogleOAuth {
    constructor() {
        this.oauth2Client = null;
        this.initialized = false;
    }
    
    async initialize() {
        // For GitHub deployment, we'll use environment variables
        const CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
        const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;
        const REDIRECT_URI = process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3000/auth/google/callback';
        
        if (!CLIENT_ID || !CLIENT_SECRET) {
            console.warn('Google OAuth credentials not found. Using mock authentication for development.');
            return false;
        }
        
        this.oauth2Client = new google.auth.OAuth2(
            CLIENT_ID,
            CLIENT_SECRET,
            REDIRECT_URI
        );
        
        this.initialized = true;
        console.log('Google OAuth initialized successfully');
        return true;
    }
    
    getAuthUrl() {
        if (!this.initialized) {
            return null; // Fallback to mock auth
        }
        
        const scopes = [
            'https://www.googleapis.com/auth/userinfo.email',
            'https://www.googleapis.com/auth/userinfo.profile'
        ];
        
        return this.oauth2Client.generateAuthUrl({
            access_type: 'offline',
            scope: scopes,
            prompt: 'consent'
        });
    }
    
    async getToken(code) {
        if (!this.initialized) {
            return this.getMockToken();
        }
        
        try {
            const { tokens } = await this.oauth2Client.getToken(code);
            this.oauth2Client.setCredentials(tokens);
            return tokens;
        } catch (error) {
            console.error('Error getting token:', error);
            throw error;
        }
    }
    
    async getUserInfo(tokens) {
        if (!this.initialized) {
            return this.getMockUserInfo();
        }
        
        this.oauth2Client.setCredentials(tokens);
        const oauth2 = google.oauth2({
            auth: this.oauth2Client,
            version: 'v2'
        });
        
        const { data } = await oauth2.userinfo.get();
        return data;
    }
    
    getMockToken() {
        // Mock token for development
        return {
            access_token: 'mock_access_token',
            refresh_token: 'mock_refresh_token',
            expiry_date: Date.now() + 3600 * 1000
        };
    }
    
    getMockUserInfo() {
        // Mock user for development
        return {
            id: 'mock_' + Date.now(),
            email: 'testuser@example.com',
            name: 'Test User',
            picture: 'https://ui-avatars.com/api/?name=Test+User',
            verified_email: true
        };
    }
}

module.exports = new GoogleOAuth();