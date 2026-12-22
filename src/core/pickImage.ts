import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { launchImageLibraryAsync } from 'expo-image-picker';

const SIDE = 480;

/** Lets the user choose a picture and returns it small enough to be stored with the product, or null. */
export async function pickImage(): Promise<string | null> {
  const picked = await launchImageLibraryAsync({ mediaTypes: ['images'] });
  const image = picked.assets?.[0];
  if (!image) return null;
  const context = ImageManipulator.manipulate(image.uri);
  if (Math.max(image.width, image.height) > SIDE) context.resize(image.width >= image.height ? { width: SIDE } : { height: SIDE });
  const { base64 } = await (await context.renderAsync()).saveAsync({ base64: true, compress: 0.7, format: SaveFormat.JPEG });
  return `data:image/jpeg;base64,${base64!.replace(/^data:[^,]*,/, '')}`;
}
