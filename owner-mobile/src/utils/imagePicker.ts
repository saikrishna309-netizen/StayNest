// ============================================================================
// StayNests Image & Camera Picker Adapter
// Opens Live Camera & Photo Gallery on Android/iOS, and File Input on Web.
// Encodes picked images as compact Data URLs (`data:image/jpeg;base64,...`)
// so uploaded photos persist to PostgreSQL and load publicly on staynests.com.
// ============================================================================

import { Alert, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';

const assetToUploadUri = (asset: ImagePicker.ImagePickerAsset): string => {
  if (asset.base64) {
    const mime = asset.mimeType && asset.mimeType.startsWith('image/') ? asset.mimeType : 'image/jpeg';
    return `data:${mime};base64,${asset.base64}`;
  }
  return asset.uri;
};

const compressWebFileToDataUrl = (file: File): Promise<string | null> => {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const rawUrl = (event.target?.result as string) || '';
      if (!rawUrl || typeof Image === 'undefined' || typeof document === 'undefined') {
        resolve(rawUrl || null);
        return;
      }
      // Keep already small images untouched; downscale large camera images cleanly
      if (rawUrl.length <= 320_000) {
        resolve(rawUrl);
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 1080;
          const scale = Math.min(1, maxDim / Math.max(img.width || maxDim, img.height || maxDim));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.72));
        } catch {
          resolve(rawUrl);
        }
      };
      img.onerror = () => resolve(rawUrl);
      img.src = rawUrl;
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
};

export const pickImageFromDevice = async (): Promise<string | null> => {
  if (Platform.OS === 'web') {
    return pickImageWeb();
  }

  return new Promise((resolve) => {
    Alert.alert(
      '📷 Add Photo',
      'Choose an option to upload photo:',
      [
        {
          text: '📸 Take Photo (Camera)',
          onPress: async () => {
            try {
              const { status } = await ImagePicker.requestCameraPermissionsAsync();
              if (status !== 'granted') {
                Alert.alert('Permission Denied', 'Camera permission is required to capture a photo.');
                resolve(null);
                return;
              }
              const result = await ImagePicker.launchCameraAsync({
                mediaTypes: ['images'],
                allowsEditing: true,
                aspect: [4, 3],
                quality: 0.45,
                base64: true,
              });
              if (!result.canceled && result.assets && result.assets.length > 0) {
                resolve(assetToUploadUri(result.assets[0]));
              } else {
                resolve(null);
              }
            } catch (err: any) {
              console.log('Camera error:', err?.message);
              resolve(null);
            }
          },
        },
        {
          text: '🖼️ Choose from Gallery',
          onPress: async () => {
            try {
              const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
              if (status !== 'granted') {
                Alert.alert('Permission Denied', 'Photo gallery permission is required.');
                resolve(null);
                return;
              }
              const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images'],
                allowsEditing: true,
                aspect: [4, 3],
                quality: 0.45,
                base64: true,
              });
              if (!result.canceled && result.assets && result.assets.length > 0) {
                resolve(assetToUploadUri(result.assets[0]));
              } else {
                resolve(null);
              }
            } catch (err: any) {
              console.log('Gallery error:', err?.message);
              resolve(null);
            }
          },
        },
        {
          text: 'Cancel',
          style: 'cancel',
          onPress: () => resolve(null),
        },
      ]
    );
  });
};

const pickImageWeb = (): Promise<string | null> => {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve(null);
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = async (e: any) => {
      const file = e.target?.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      resolve(await compressWebFileToDataUrl(file));
    };
    input.click();
  });
};

export const pickMultipleImagesFromDevice = async (): Promise<string[]> => {
  if (Platform.OS === 'web') {
    return new Promise((resolve) => {
      if (typeof document === 'undefined') {
        resolve([]);
        return;
      }
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.multiple = true;
      input.onchange = async (e: any) => {
        const files: File[] = Array.from(e.target?.files || []);
        if (!files.length) {
          resolve([]);
          return;
        }
        const results = await Promise.all(files.map(compressWebFileToDataUrl));
        resolve(results.filter((url): url is string => Boolean(url)));
      };
      input.click();
    });
  }

  try {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      return [];
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      quality: 0.45,
      base64: true,
    });
    if (!result.canceled && result.assets) {
      return result.assets.map(assetToUploadUri);
    }
    return [];
  } catch {
    return [];
  }
};
