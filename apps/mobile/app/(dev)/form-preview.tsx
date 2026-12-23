import { useLocalSearchParams, useRouter } from 'expo-router';

import { FAMILIES, FormList } from '@/dev/form-preview/FormList';
import { FormPreview } from '@/dev/form-preview/FormPreview';
import { formNamed } from '@/dev/form-preview/forms';
import { STEPS } from '@/services/form-engine';

/** The list of forms, and one of them: `form-preview?form=form-v0001&family=twelve&step=members`. */
export default function FormPreviewRoute() {
  const router = useRouter();
  const { form, family, step } = useLocalSearchParams<Partial<Record<string, string>>>();
  const back = () => router.back();
  if (form === undefined) {
    return (
      <FormList
        onOpen={(name, begins) =>
          router.push({ pathname: '/form-preview', params: { form: name, family: begins } })
        }
        onBack={back}
      />
    );
  }
  return (
    <FormPreview
      name={form}
      definition={formNamed(form)}
      family={family === 'twelve' ? FAMILIES.twelve : FAMILIES.nobody}
      startAt={STEPS.find((one) => one === step)}
      onLeave={back}
    />
  );
}
