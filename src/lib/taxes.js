import { taxConfig } from '../config/taxConfig'

export function getTaxConfigForGroup(group = 3, config = taxConfig) {
  const selectedGroup = Number(group) || 3
  const groupConfig = config.groups?.[selectedGroup]
  if (!groupConfig) {
    return {
      ...config,
      group: selectedGroup,
      singleTax: { mode: 'income', rate: Number(config.singleRate) || 0 },
      warTax: { mode: 'income', rate: Number(config.warRate) || 0 },
    }
  }
  return {
    ...config,
    ...groupConfig,
    group: selectedGroup,
    incomeLimit: config.minWage * groupConfig.incomeLimitMultiplier,
  }
}

function calculateTax(income, tax, months, minWage) {
  return tax.mode === 'fixed'
    ? minWage * tax.minWageRate * months
    : income * tax.rate
}

export function calcQuarter(incomeUAH, config = getTaxConfigForGroup(3)) {
  const income = Math.max(0, Number(incomeUAH) || 0)
  const taxConfigForGroup = config.singleTax ? config : getTaxConfigForGroup(config.group || 3, config)
  const single = calculateTax(income, taxConfigForGroup.singleTax, 3, taxConfigForGroup.minWage)
  const war = calculateTax(income, taxConfigForGroup.warTax, 3, taxConfigForGroup.minWage)
  const esv = taxConfigForGroup.minWage * taxConfigForGroup.esvRate * 3
  return { single, war, esv, total: single + war + esv }
}

export function calcMonth(incomeUAH, config = getTaxConfigForGroup(3)) {
  const income = Math.max(0, Number(incomeUAH) || 0)
  const taxConfigForGroup = config.singleTax ? config : getTaxConfigForGroup(config.group || 3, config)
  const single = calculateTax(income, taxConfigForGroup.singleTax, 1, taxConfigForGroup.minWage)
  const war = calculateTax(income, taxConfigForGroup.warTax, 1, taxConfigForGroup.minWage)
  const esv = taxConfigForGroup.minWage * taxConfigForGroup.esvRate
  return { single, war, esv, total: single + war + esv }
}

export const getQuarter = (date = new Date()) => Math.floor(new Date(date).getMonth() / 3) + 1

export function getYearIncome(incomes, year = taxConfig.year) {
  return incomes
    .filter((income) => new Date(`${income.date}T12:00:00`).getFullYear() === year)
    .reduce((sum, income) => sum + (Number(income.amountUAH) || 0), 0)
}
