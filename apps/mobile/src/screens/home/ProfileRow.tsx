import { PhotoOrInitials } from '@/design-system/components/people/PhotoOrInitials';
import { ListRow } from '@/design-system/components/structure/ListRow';
import { useAppearance } from '@/design-system/theme/appearance';

export interface ProfileRowProps {
  /** Null where the phone does not know it. */
  readonly name: string | null;
  readonly onPress: () => void;
}

/** Who is signed in, and the one way into Settings. S25 adds the photo, S28 the role and the area. */
export function ProfileRow({ name, onPress }: ProfileRowProps) {
  // Beside the initials of that size there is no room left for a name on a small phone.
  const { stacks } = useAppearance();
  if (name === null) {
    return <ListRow title="settings.title" icon="person" onPress={onPress} testID="profile-row" />;
  }
  return (
    <ListRow
      title={{ text: name }}
      detail="settings.title"
      leading={stacks ? undefined : <PhotoOrInitials name={name} />}
      onPress={onPress}
      testID="profile-row"
    />
  );
}
