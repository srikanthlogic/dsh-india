/**
 * dsh-india-money: offline Indian money, GST split, and fiscal-period tools.
 * No network, no storage, no state. Rates are caller-supplied.
 */
import { defineTool } from '@deepseek-ai/dsh-tools'
import { amountInWords, fiscalPeriod, formatInr, gstSplit } from './lib/money.mjs'

export const name = 'dsh-india-money'
export const inject = ['tools']

const TEXT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    text: { type: 'string', required: true },
  },
}

const GST_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    taxable: { type: 'number', required: true },
    rate: { type: 'number', required: true },
    tax: { type: 'number', required: true },
    cgst: { type: 'number', required: true },
    sgst: { type: 'number', required: true },
    igst: { type: 'number', required: true },
    total: { type: 'number', required: true },
    inclusive: { type: 'boolean', required: true },
    intraState: { type: 'boolean', required: true },
  },
}

const FISCAL_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    fiscalYear: { type: 'string', required: true },
    assessmentYear: { type: 'string', required: true },
    quarter: { type: 'string', required: true },
    quarterStart: { type: 'string', required: true },
    quarterEnd: { type: 'string', required: true },
    fiscalYearStart: { type: 'string', required: true },
    fiscalYearEnd: { type: 'string', required: true },
  },
}

const AMOUNT_PARAMETER = {
  type: 'number',
  required: true,
  description: 'Amount in rupees as a JSON number (for example 1234567.89).',
}

function renderGst(_args, value) {
  const split = value.intraState
    ? `CGST ${formatInr(value.cgst)} + SGST ${formatInr(value.sgst)}`
    : `IGST ${formatInr(value.igst)}`
  return [{
    type: 'text',
    text: `GST ${value.rate}% (${value.intraState ? 'intra-state' : 'inter-state'}, ${value.inclusive ? 'inclusive' : 'exclusive'}): taxable ${formatInr(value.taxable)}, ${split}, total ${formatInr(value.total)}.`,
  }]
}

function renderFiscal(_args, value) {
  return [{
    type: 'text',
    text: `FY ${value.fiscalYear} ${value.quarter} (${value.quarterStart} to ${value.quarterEnd}); assessment year ${value.assessmentYear}.`,
  }]
}

export function apply(ctx) {
  ctx.tools.register(defineTool({
    name: 'india_format_inr',
    description: 'Format a rupee amount with Indian digit grouping (12,34,567.89) and the ₹ symbol. Rounding is half-up; decimals default to 2 (allowed 0-4). Amounts up to 10^15 are supported. Works offline; formatting only.',
    parameters: {
      amount: {
        ...AMOUNT_PARAMETER,
        description: 'Amount in rupees as a JSON number, e.g. 1234567.89. Negative values are accepted and formatted with a leading minus.',
      },
      decimals: {
        type: 'integer',
        description: 'Digits after the decimal point, 0 to 4. Defaults to 2.',
      },
      symbol: {
        type: 'boolean',
        description: 'Include the ₹ symbol. Defaults to true; false returns grouped digits only.',
      },
    },
    output: {
      schema: TEXT_SCHEMA,
      render: (_args, value) => [{ type: 'text', text: value.text }],
    },
    execute(args) {
      return { text: formatInr(args.amount, { decimals: args.decimals ?? 2, symbol: args.symbol ?? true }) }
    },
    presentCall: args => ({ card: 'generic', title: 'Format INR', kind: 'other', rawInput: { amount: args.amount } }),
  }))

  ctx.tools.register(defineTool({
    name: 'india_amount_in_words',
    description: 'Write an amount in words using the Indian numbering system: thousand, lakh, and crore (for example, "Twelve Lakh Thirty-Four Thousand Five Hundred Sixty-Seven Rupees and Eighty-Nine Paise Only"). Paise are rounded half-up. Supports amounts from 0 up to 9×10^13 rupees. Works offline.',
    parameters: {
      amount: {
        ...AMOUNT_PARAMETER,
        description: 'Amount in rupees as a JSON number, zero or greater. Up to 2 decimal places are used (paise); extra digits are rounded half-up.',
      },
    },
    output: {
      schema: TEXT_SCHEMA,
      render: (_args, value) => [{ type: 'text', text: value.text }],
    },
    execute(args) {
      return { text: amountInWords(args.amount) }
    },
    presentCall: args => ({ card: 'generic', title: 'Amount in words', kind: 'other', rawInput: { amount: args.amount } }),
  }))

  ctx.tools.register(defineTool({
    name: 'india_gst_split',
    description: 'Split GST on an amount at a caller-supplied rate. inclusive=true treats amount as the GST-inclusive total; otherwise amount is taxable and GST is added. intraState=true (default) splits tax into CGST and SGST equally (an odd paise goes to SGST); intraState=false assigns IGST. Returns taxable, tax, cgst, sgst, igst, and total. Amounts are in rupees (max 10^11), rate from 0 to 100. Works offline; results are arithmetic, not tax advice, and the caller supplies the correct rate.',
    parameters: {
      amount: AMOUNT_PARAMETER,
      rate: {
        type: 'number',
        required: true,
        description: 'GST rate as a percentage from 0 to 100 (for example 18). Caller-supplied; no slab or HSN lookup is performed.',
      },
      inclusive: {
        type: 'boolean',
        description: 'true if amount already includes GST (default false: amount is taxable).',
      },
      intraState: {
        type: 'boolean',
        description: 'true (default) for CGST+SGST; false for IGST.',
      },
    },
    output: { schema: GST_SCHEMA, render: renderGst },
    execute(args) {
      return gstSplit({
        amount: args.amount,
        rate: args.rate,
        inclusive: args.inclusive ?? false,
        intraState: args.intraState ?? true,
      })
    },
    presentCall: args => ({ card: 'generic', title: 'GST split', kind: 'other', rawInput: { amount: args.amount, rate: args.rate } }),
  }))

  ctx.tools.register(defineTool({
    name: 'india_fiscal_period',
    description: 'Find the Indian fiscal year (April 1 - March 31), assessment year, and quarter for a calendar date in YYYY-MM-DD form. Returns fiscalYear (e.g. 2025-26), assessmentYear (e.g. 2026-27), quarter (Q1 Apr-Jun, Q2 Jul-Sep, Q3 Oct-Dec, Q4 Jan-Mar), quarterStart, quarterEnd, fiscalYearStart, and fiscalYearEnd. Works offline; calendar lookup only, not tax advice.',
    parameters: {
      date: {
        type: 'string',
        required: true,
        description: 'Calendar date as YYYY-MM-DD (for example 2025-12-25). Must be a real date between 1900 and 2199.',
      },
    },
    output: { schema: FISCAL_SCHEMA, render: renderFiscal },
    execute(args) {
      return fiscalPeriod(args.date)
    },
    presentCall: args => ({ card: 'generic', title: 'Fiscal period', kind: 'other', rawInput: { date: args.date } }),
  }))
}

