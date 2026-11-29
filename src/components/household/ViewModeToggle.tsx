import { SegmentedControl } from '@/components/ui';
import { useActiveHousehold, useEffectiveViewMode, useHouseholdStore } from '@/stores/householdStore';
import type { ViewMode } from '@/types/domain';

/** Personal ↔ Family Shared dashboard scope. Family is disabled until a household exists. */
export function ViewModeToggle() {
  const household = useActiveHousehold();
  const mode = useEffectiveViewMode();
  const setViewMode = useHouseholdStore((s) => s.setViewMode);

  return (
    <SegmentedControl<ViewMode>
      accessibilityLabel="Dashboard view"
      value={mode}
      onChange={setViewMode}
      segments={[
        { value: 'personal', label: 'Personal' },
        { value: 'family', label: household ? household.name : 'Family', disabled: !household },
      ]}
    />
  );
}
