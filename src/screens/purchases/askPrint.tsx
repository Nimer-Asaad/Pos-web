import { trNow } from '@/core/i18n';
import { Button, Col, Txt } from '@/ui/basic';
import { AlertDialog, showDialog, snack } from '@/ui/overlay';

/** The original has no paper for purchases yet: it asks, then only shows a message. */
export async function askPrint({ title, lines, done }: { title: string; lines: string[]; done: string }) {
  const ok = await showDialog<boolean>((close) => (
    <AlertDialog title={title} actions={<>
      <Button kind="text" label={trNow('إلغاء', 'Cancel')} onPress={() => close()} />
      <Button dense icon="print" label={trNow('طباعة', 'Print')} onPress={() => close(true)} />
    </>}>
      <Col gap={16}>{lines.map((l) => <Txt key={l}>{l}</Txt>)}</Col>
    </AlertDialog>
  ));
  if (ok) snack(done);
}
