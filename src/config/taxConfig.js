export const taxConfig = {
  year: 2026,
  minWage: 8647,
  singleRate: 0.05,
  warRate: 0.01,
  esvRate: 0.22,
  incomeLimit: 10091049,
  groups: {
    1: {
      incomeLimitMultiplier: 167,
      singleTax: { mode: 'fixed', minWageRate: 0.1 },
      warTax: { mode: 'fixed', minWageRate: 0.1 },
    },
    2: {
      incomeLimitMultiplier: 834,
      singleTax: { mode: 'fixed', minWageRate: 0.2 },
      warTax: { mode: 'fixed', minWageRate: 0.1 },
    },
    3: {
      incomeLimitMultiplier: 1167,
      singleTax: { mode: 'income', rate: 0.05 },
      warTax: { mode: 'income', rate: 0.01 },
    },
  },
  deadlines: {
    declarationDaysAfterQuarter: 40,
    singleTaxDaysAfterQuarter: 50,
    esvDaysAfterQuarter: 20,
    warDaysAfterMonth: 20,
  },
}
