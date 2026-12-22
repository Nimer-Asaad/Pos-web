import { useState } from 'react';

import { trNow, useT } from '@/core/i18n';
import { recoveryCode, useSettings } from '@/core/settings';
import { Button, Col } from '@/ui/basic';
import { Field } from '@/ui/forms';
import { AlertDialog, showDialog, snack } from '@/ui/overlay';

type Input = { label: string; hint?: string };
type FormProps = {
  title: string;
  inputs: Input[];
  confirm: string;
  /** Returns the message to show when it is refused. */
  submit: (values: string[]) => string | null;
  onForgot?: () => void;
  close: (ok?: boolean) => void;
};

function PinForm({ title, inputs, confirm, submit, onForgot, close }: FormProps) {
  const { tr } = useT();
  const [values, setValues] = useState(() => inputs.map(() => ''));
  const go = () => {
    const problem = submit(values);
    if (problem) snack(problem);
    else close(true);
  };
  return (
    <AlertDialog title={title} width={360} actions={<>
      {onForgot ? <Button kind="text" label={tr('نسيت كلمة المرور؟', 'Forgot password?')} onPress={onForgot} /> : null}
      <Button kind="text" label={tr('إلغاء', 'Cancel')} onPress={() => close(false)} />
      <Button dense label={confirm} onPress={go} />
    </>}>
      <Col gap={12}>
        {inputs.map((f, i) => (
          <Field key={f.label} testID={`pin-${i}`} secure digits autoFocus={i === 0} label={f.label} hint={f.hint} value={values[i]!} onChange={(v) => setValues(values.map((x, j) => (j === i ? v : x)))} onSubmit={i === inputs.length - 1 ? go : undefined} />
        ))}
      </Col>
    </AlertDialog>
  );
}

const ask = (p: Omit<FormProps, 'close' | 'onForgot'> & { forgot?: () => void }) =>
  showDialog<boolean>((close) => <PinForm {...p} close={close} onForgot={p.forgot && (() => { close(false); p.forgot!(); })} />).then((ok) => ok ?? false);

const newPassword = (): Input => ({ label: trNow('كلمة المرور الجديدة', 'New Password') });
const save = (password: string) => useSettings.getState().setCostPassword(password);

/** The original came with a password in its code. Here the shop picks one the first time it is needed. */
const choosePassword = () => ask({
  title: trNow('اختر كلمة مرور للتكلفة', 'Choose a cost password'),
  inputs: [newPassword()],
  confirm: trNow('حفظ', 'Save'),
  submit: ([password]) => (save(password!) ? null : trNow('كلمة المرور فارغة', 'The password is empty')),
});

export async function askCostPassword({ title, forgot }: { title: string; forgot?: () => void }): Promise<boolean> {
  if (useSettings.getState().costPassword === null) return choosePassword();
  return ask({
    title,
    inputs: [{ label: trNow('كلمة المرور', 'Password'), hint: trNow('أدخل الرقم السري', 'Enter PIN') }],
    confirm: trNow('تأكيد', 'Confirm'),
    submit: ([typed]) => (typed!.trim() === useSettings.getState().costPassword ? null : trNow('كلمة المرور غير صحيحة', 'Incorrect password')),
    forgot,
  });
}

export async function changeCostPassword() {
  const current = useSettings.getState().costPassword;
  const ok = current === null ? await choosePassword() : await ask({
    title: trNow('تغيير كلمة مرور التكلفة', 'Change Cost Password'),
    inputs: [{ label: trNow('كلمة المرور الحالية', 'Current Password') }, newPassword()],
    confirm: trNow('حفظ', 'Save'),
    submit: ([typed, next]) => (typed!.trim() === current && save(next!) ? null : trNow('فشل التغيير: تأكد من كلمة المرور الحالية', 'Change failed: verify current password')),
  });
  if (ok) snack(trNow('تم تغيير كلمة المرور بنجاح', 'Password changed successfully'));
}

type RecoverTexts = { title: string; hint: string; confirm: string; done: string; refused: string };

export async function recoverCostPassword(t: RecoverTexts) {
  const ok = await ask({
    title: t.title,
    inputs: [{ label: trNow('رمز الاستعادة', 'Recovery Code'), hint: t.hint }, newPassword()],
    confirm: t.confirm,
    submit: ([code, next]) => (code!.trim() === recoveryCode && save(next!) ? null : t.refused),
  });
  if (ok) snack(t.done);
}
