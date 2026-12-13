// Cross-platform lightweight event bus (works on Android/iOS native & Web)
type Listener = () => void;

const dataListeners = new Set<Listener>();

export const onDataChanged = (listener: Listener): (() => void) => {
  dataListeners.add(listener);
  return () => {
    dataListeners.delete(listener);
  };
};

export const emitDataChanged = () => {
  dataListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  });
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    try {
      window.dispatchEvent(new CustomEvent('staynest_tenant_updated'));
      window.dispatchEvent(new CustomEvent('staynest_expense_added'));
    } catch {
      // ignore
    }
  }
};

export type AppTabKey = 'dashboard' | 'properties' | 'tenants' | 'management' | 'profile';
type ScrollTopListener = (tab: AppTabKey) => void;
const scrollTopListeners = new Set<ScrollTopListener>();

export const onScrollToTop = (tab: AppTabKey, cb: () => void): (() => void) => {
  const listener: ScrollTopListener = (targetTab) => {
    if (targetTab === tab) cb();
  };
  scrollTopListeners.add(listener);
  return () => {
    scrollTopListeners.delete(listener);
  };
};

export const emitScrollToTop = (tab: AppTabKey) => {
  scrollTopListeners.forEach((fn) => {
    try {
      fn(tab);
    } catch {}
  });
};

const addExpenseListeners = new Set<Listener>();
let pendingOpenAddExpense = false;

export const onOpenAddExpense = (cb: Listener): (() => void) => {
  addExpenseListeners.add(cb);
  if (pendingOpenAddExpense) {
    pendingOpenAddExpense = false;
    try {
      cb();
    } catch {}
  }
  return () => {
    addExpenseListeners.delete(cb);
  };
};

export const emitOpenAddExpense = () => {
  if (addExpenseListeners.size === 0) {
    // FinanceScreen may not be mounted yet on native when switching from Home tab
    pendingOpenAddExpense = true;
  } else {
    pendingOpenAddExpense = false;
  }
  addExpenseListeners.forEach((fn) => {
    try {
      fn();
    } catch {}
  });
};

type MonthListener = (month: string) => void;
const monthListeners = new Set<MonthListener>();

export const onMonthChanged = (cb: MonthListener): (() => void) => {
  monthListeners.add(cb);
  return () => {
    monthListeners.delete(cb);
  };
};

export const emitMonthChanged = (month: string) => {
  monthListeners.forEach((fn) => {
    try {
      fn(month);
    } catch {}
  });
};
