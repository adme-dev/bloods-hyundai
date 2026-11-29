/**
 * Resolve a department's trading hours from site config.
 *
 * DriveAgent publishes hours as `departments.{dept}.trading.{day}[0]`
 * ({ open, close, current: { value, label } }). Older configs used
 * `trading_hours.{dept}.hours` or a flat `trading_hours` day map. Components
 * that only read `trading_hours` fell through to hard-coded defaults, so the
 * site ignored the hours the dealer set in DriveAgent.
 */

export type TradingDepartment = 'sales' | 'service' | 'parts';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;

// A department with no hours of its own shows the next one in its chain.
const FALLBACK_CHAIN: Record<TradingDepartment, TradingDepartment[]> = {
  sales: ['sales'],
  service: ['service', 'sales'],
  parts: ['parts', 'service', 'sales'],
};

function fromDriveAgentTrading(trading: any): Record<string, string> | null {
  if (!trading || typeof trading !== 'object') return null;

  const hours: Record<string, string> = {};
  let found = false;

  for (const day of DAYS) {
    const entry = trading[day.toLowerCase()]?.[0];
    if (!entry) {
      hours[day] = 'Closed';
      continue;
    }
    found = true;
    const status = entry.current?.value;
    if (status && status !== 'open') {
      hours[day] = entry.current?.label || 'Closed';
    } else if (entry.open && entry.close) {
      hours[day] = `${entry.open} – ${entry.close}`;
    } else {
      hours[day] = 'Closed';
    }
  }

  return found ? hours : null;
}

function resolveOne(site: any, dept: TradingDepartment): Record<string, any> | null {
  const driveAgent = fromDriveAgentTrading(site?.departments?.[dept]?.trading);
  if (driveAgent) return driveAgent;

  const legacy = site?.trading_hours;
  if (legacy && typeof legacy === 'object' && !Array.isArray(legacy) && legacy[dept]?.hours) {
    return legacy[dept].hours;
  }
  return null;
}

/**
 * Day-name keyed hours (Monday…Sunday) for a department, or null when the
 * site config has none, so the caller can apply its own default.
 */
export function resolveDepartmentHours(site: any, dept: TradingDepartment): Record<string, any> | null {
  for (const candidate of FALLBACK_CHAIN[dept]) {
    const hours = resolveOne(site, candidate);
    if (hours) return hours;
  }

  const legacy = site?.trading_hours;
  if (legacy && typeof legacy === 'object' && !Array.isArray(legacy) && (legacy.Monday || legacy.monday)) {
    return legacy;
  }
  return null;
}
