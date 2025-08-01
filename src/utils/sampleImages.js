// Sample images for testing - later we'll replace with Firebase images
export const generateSampleImages = (albumId, count) => {
    const imageCategories = {
      1: 'birthday', // Birthday Party
      2: 'wedding',  // Wedding Ceremony  
      3: 'nature',   // Summer Vacation
      4: 'family',   // Family Reunion
      5: 'business', // Work Events
      6: 'friends',  // Friends Hangout
    };
  
    const category = imageCategories[albumId] || 'nature';
    const images = [];
  
    for (let i = 1; i <= count; i++) {
      images.push({
        id: `${albumId}_${i}`,
        uri: `https://picsum.photos/400/400?random=${albumId}${i}`,
        albumId: albumId,
        filename: `IMG_${String(i).padStart(4, '0')}.jpg`,
        size: Math.floor(Math.random() * 2000000) + 500000, // Random file size
        timestamp: new Date(Date.now() - Math.floor(Math.random() * 10000000000)).toISOString(),
        blurhash: 'LKN]RdIAs.xbOTk7jLay4.o|=|yD', // Default blurhash for loading
        isSelected: false,
      });
    }
  
    return images;
  };
  
  // Alternative: Use themed images (comment out the above and use this for more realistic images)
  export const getThemedSampleImages = (albumId, count) => {
    const themes = {
      1: 'celebration', // Birthday
      2: 'wedding',     // Wedding
      3: 'travel',      // Vacation
      4: 'people',      // Family
      5: 'office',      // Work
      6: 'friends',     // Friends
    };
  
    const theme = themes[albumId] || 'nature';
    const images = [];
  
    for (let i = 1; i <= count; i++) {
      images.push({
        id: `${albumId}_${i}`,
        uri: `https://source.unsplash.com/400x400/?${theme}&sig=${albumId}${i}`,
        albumId: albumId,
        filename: `IMG_${String(i).padStart(4, '0')}.jpg`,
        size: Math.floor(Math.random() * 2000000) + 500000,
        timestamp: new Date(Date.now() - Math.floor(Math.random() * 10000000000)).toISOString(),
        blurhash: 'LKN]RdIAs.xbOTk7jLay4.o|=|yD',
        isSelected: false,
      });
    }
  
    return images;
  };