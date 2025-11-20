# Authentication System - Tree Creator

## Overview

This project now includes a complete authentication system with modern, animated login and signup pages. The authentication system provides secure user registration, login, and session management.

## Features

### Frontend Authentication Features
- **Modern Animated UI**: Beautiful login and signup pages with smooth animations
- **Form Validation**: Real-time validation with helpful error messages
- **Password Strength Indicator**: Visual feedback for password strength
- **Responsive Design**: Works perfectly on desktop and mobile devices
- **Dark Theme**: Matches the project's existing dark theme
- **Loading States**: Smooth loading animations during authentication
- **Auto-focus Management**: Smart focus handling for better UX

### Backend Authentication Features
- **Secure Password Hashing**: Uses bcryptjs for password security
- **JWT Token Authentication**: Stateless authentication with JSON Web Tokens
- **Token Blacklisting**: Secure logout with token invalidation
- **Input Validation**: Comprehensive server-side validation
- **Error Handling**: Detailed error messages and proper HTTP status codes
- **User Management**: Complete user profile management

## Setup Instructions

### 1. Install Backend Dependencies

Navigate to the backend directory and install the new authentication dependencies:

```bash
cd Tree-creator-main/backend
npm install
```

The following new dependencies have been added:
- `bcryptjs`: Password hashing
- `jsonwebtoken`: JWT token management
- `uuid`: Unique user ID generation

### 2. Environment Configuration

Create a `.env` file in the `Tree-creator-main/backend/` directory with the following variables:

```env
# Google Gemini AI API Key
GEMINI_API_KEY=your_gemini_api_key_here

# JWT Secret for authentication (change this in production!)
JWT_SECRET=your-super-secret-jwt-key-change-in-production

# JWT Expiration time
JWT_EXPIRES_IN=7d

# Server Port
PORT=5000
```

**Important**: Change the `JWT_SECRET` to a secure random string in production!

### 3. Start the Application

1. **Start the Backend Server**:
   ```bash
   cd Tree-creator-main/backend
   npm start
   # or for development with auto-reload:
   npm run dev
   ```

2. **Start the Frontend**:
   ```bash
   cd Tree-creator-main/ui
   npm start
   ```

## Authentication Flow

### 1. User Registration
- Users can create accounts with email, password, first name, and last name
- Password must be at least 8 characters with uppercase, lowercase, and number
- Email validation ensures proper email format
- Real-time password strength indicator

### 2. User Login
- Secure login with email and password
- JWT token generated upon successful authentication
- Token stored in localStorage for session persistence
- Automatic token verification on app load

### 3. Session Management
- Tokens are automatically verified on app startup
- Secure logout with token blacklisting
- User profile information displayed in header
- Automatic redirect to login if token is invalid

## API Endpoints

### Authentication Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/signup` | Register a new user |
| POST | `/api/auth/login` | Login with email/password |
| GET | `/api/auth/verify` | Verify JWT token |
| POST | `/api/auth/logout` | Logout and blacklist token |
| PUT | `/api/auth/profile` | Update user profile |
| PUT | `/api/auth/change-password` | Change user password |
| POST | `/api/auth/forgot-password` | Request password reset |
| POST | `/api/auth/reset-password` | Reset password with token |

### Request/Response Examples

#### Signup
```javascript
// Request
POST /api/auth/signup
{
  "email": "user@example.com",
  "password": "SecurePass123",
  "firstName": "John",
  "lastName": "Doe"
}

// Response
{
  "success": true,
  "message": "User created successfully",
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": "uuid-here",
    "email": "user@example.com",
    "firstName": "John",
    "lastName": "Doe",
    "createdAt": "2024-01-01T00:00:00.000Z",
    "role": "user"
  }
}
```

#### Login
```javascript
// Request
POST /api/auth/login
{
  "email": "user@example.com",
  "password": "SecurePass123"
}

// Response
{
  "success": true,
  "message": "Login successful",
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": "uuid-here",
    "email": "user@example.com",
    "firstName": "John",
    "lastName": "Doe",
    "createdAt": "2024-01-01T00:00:00.000Z",
    "role": "user"
  }
}
```

## Security Features

### Password Security
- Passwords are hashed using bcryptjs with 12 salt rounds
- Password strength validation (8+ chars, uppercase, lowercase, number)
- Secure password comparison using bcrypt

### Token Security
- JWT tokens with configurable expiration
- Token blacklisting for secure logout
- Automatic token verification on protected routes

### Input Validation
- Server-side validation for all inputs
- Email format validation
- Password strength requirements
- XSS protection through proper escaping

## UI Components

### LoginPage Component
- Email and password input fields
- Remember me checkbox
- Forgot password link
- Smooth animations and transitions
- Real-time form validation

### SignupPage Component
- First name, last name, email, and password fields
- Password confirmation field
- Password strength indicator
- Terms and conditions agreement
- Responsive design for mobile devices

### AuthContext
- Centralized authentication state management
- Token management and storage
- User session persistence
- Automatic token refresh handling

## Styling

The authentication pages use a comprehensive CSS system (`AuthStyles.css`) with:

- **CSS Variables**: Consistent color scheme and theming
- **Animations**: Smooth transitions and hover effects
- **Responsive Design**: Mobile-first approach
- **Accessibility**: High contrast mode and reduced motion support
- **Modern Effects**: Glassmorphism, gradients, and shadows

## Development Notes

### Data Storage
- Currently uses in-memory storage for demo purposes
- In production, integrate with a proper database (MongoDB, PostgreSQL, etc.)
- User data is stored temporarily and will be lost on server restart

### Production Considerations
1. **Database Integration**: Replace in-memory storage with persistent database
2. **Email Service**: Implement actual email sending for password reset
3. **Rate Limiting**: Add rate limiting to prevent brute force attacks
4. **HTTPS**: Ensure all communication is over HTTPS
5. **Environment Variables**: Use secure environment variable management
6. **Logging**: Implement proper logging and monitoring

### Testing
- Test user registration and login flows
- Verify token expiration and refresh
- Test password strength validation
- Verify responsive design on different devices

## Troubleshooting

### Common Issues

1. **"useAuth must be used within an AuthProvider"**
   - Ensure the App component is wrapped with AuthProvider in index.js

2. **Authentication requests failing**
   - Check that the backend server is running on port 5000
   - Verify the API endpoints are correctly configured

3. **Token verification errors**
   - Ensure JWT_SECRET is set in environment variables
   - Check that tokens haven't expired

4. **Styling issues**
   - Ensure AuthStyles.css is imported in the authentication components
   - Check for CSS conflicts with existing styles

## Future Enhancements

- [ ] Email verification for new accounts
- [ ] Two-factor authentication (2FA)
- [ ] Social login (Google, GitHub, etc.)
- [ ] User roles and permissions
- [ ] Account deletion functionality
- [ ] Password reset via email
- [ ] Remember me functionality
- [ ] Session timeout warnings
- [ ] Audit logging for security events

## Support

For issues or questions about the authentication system, please check:
1. This documentation
2. Browser console for client-side errors
3. Backend server logs for server-side errors
4. Network tab for API request/response details
