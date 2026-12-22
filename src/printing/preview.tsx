import * as Print from 'expo-print';

import { page } from './receipts';

/** On phones the system's own print sheet is the preview. */
export async function preview(body: string): Promise<void> {
  await Print.printAsync({ html: page(body) });
}
