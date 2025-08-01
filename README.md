# HelloBuddyApp

A React Native Expo application featuring an image gallery with Firebase integration, network status monitoring, and modern UI components.

## 🚀 Features

- **Image Gallery**: Browse and view images in a responsive grid layout
- **Firebase Integration**: Backend services for data management
- **Network Status Monitoring**: Real-time network connectivity tracking
- **Error Boundary**: Comprehensive error handling and recovery
- **Responsive Design**: Optimized for iOS and Android
- **Modern UI**: Clean, intuitive user interface with smooth animations

## 📱 Screenshots

*Screenshots will be added here*

## 🛠️ Tech Stack

- **React Native**: 0.79.5
- **Expo**: ~53.0.20
- **React Navigation**: ^7.1.16
- **Firebase**: ^12.0.0
- **React Native Gesture Handler**: ~2.24.0
- **React Native Reanimated**: ~3.17.4

## 📁 Project Structure

```
HelloBuddyApp/
├── src/
│   ├── components/
│   │   ├── common/
│   │   │   ├── ErrorBoundary.js
│   │   │   ├── GridHeader.js
│   │   │   ├── ImageGrid.js
│   │   │   ├── ImageSkeleton.js
│   │   │   └── ViewToggle.js
│   │   └── image/
│   │       └── ImageViewer.js
│   ├── constants/
│   │   └── Colors.js
│   ├── hooks/
│   │   └── useNetworkStatus.js
│   ├── navigation/
│   │   └── AppNavigator.js
│   ├── screens/
│   │   ├── GalleryScreen.js
│   │   └── HomeScreen.js
│   ├── services/
│   │   └── FirebaseService.js
│   └── utils/
│       ├── ErrorBoundary.js
│       ├── Logger.js
│       └── sampleImages.js
├── App.js
├── app.config.js
└── package.json
```

## 🚀 Getting Started

### Prerequisites

- Node.js (v16 or higher)
- npm or yarn
- Expo CLI
- iOS Simulator (for iOS development)
- Android Studio (for Android development)

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/yourusername/HelloBuddyApp.git
   cd HelloBuddyApp
   ```

2. **Install dependencies**
   ```bash
   npm install
   # or
   yarn install
   ```

3. **Set up environment variables**
   Create a `.env` file in the root directory and add your Firebase configuration:
   ```
   FIREBASE_API_KEY=your_api_key
   FIREBASE_AUTH_DOMAIN=your_auth_domain
   FIREBASE_PROJECT_ID=your_project_id
   FIREBASE_STORAGE_BUCKET=your_storage_bucket
   FIREBASE_MESSAGING_SENDER_ID=your_sender_id
   FIREBASE_APP_ID=your_app_id
   ```

4. **Start the development server**
   ```bash
   npm start
   # or
   yarn start
   ```

5. **Run on device/simulator**
   - Press `i` for iOS simulator
   - Press `a` for Android emulator
   - Scan QR code with Expo Go app on your device

## 🔧 Configuration

### Firebase Setup

1. Create a new Firebase project at [Firebase Console](https://console.firebase.google.com/)
2. Enable Authentication and Firestore
3. Add your app to the project
4. Copy the configuration to your `.env` file

### Expo Configuration

The app uses Expo's managed workflow with the following plugins:
- `expo-file-system`: For file system operations
- Additional plugins can be added in `app.config.js`

## 📱 Building for Production

### iOS
```bash
expo build:ios
```

### Android
```bash
expo build:android
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- Expo team for the amazing development platform
- React Native community for the excellent documentation
- Firebase team for the robust backend services

## 📞 Support

If you encounter any issues or have questions, please open an issue on GitHub or contact the development team.

---

**Note**: This is a development version. Some features may be in progress or experimental. 