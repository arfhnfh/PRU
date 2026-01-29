import { useEffect, useMemo, useState } from 'react'
import {
  PieChart,
  Pie,
  Cell,
  Legend,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import './App.css'

type Frequency = 'monthly' | 'annual'

type InputErrors = {
  amount?: string
  years?: string
  rate?: string
}

type YearRow = {
  year: number
  annualSavings: number
  totalWithInterest: number
}

type Summary = {
  lastYearSavings: number
  years: number
  rate: number
  totalSavings: number
  totalInterest: number
  finalBalance: number
}

const PIE_COLORS = ['#ef4444', '#991b1b'] // savings, interest

const numberFormatter = new Intl.NumberFormat('en-MY', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

function formatCurrency(value: number): string {
  return `RM ${numberFormatter.format(isFinite(value) ? value : 0)}`
}

function sanitizeNumberInput(raw: string): string {
  // Allow empty input so the user can clear the field
  if (raw.trim() === '') return ''
  const value = Number(raw)
  if (Number.isNaN(value) || value < 0) {
    return raw // keep as-is, we'll show an error
  }
  return String(value)
}

/**
 * Build the yearly projection schedule.
 *
 * We treat savings as an annuity where each year's contribution is made
 * at the end of the year and compounds annually going forward.
 *
 * For a constant annual contribution P, years n, and rate r, the final
 * value is the standard annuity formula:
 *   FV = P * ((1 + r)^n - 1) / r
 *
 * To support editable contributions per year, we generalise this by
 * compounding each year's actual contribution from the end of that year
 * to the end of the projection horizon:
 *   FV_n = sum(P_j * (1 + r)^(n - j)) for j = 1..n
 */
function buildSchedule(
  contributions: number[],
  ratePercent: number,
): { rows: YearRow[]; summary: Summary } {
  const years = contributions.length
  const rate = ratePercent / 100

  const rows: YearRow[] = []

  let finalBalance = 0

  for (let year = 1; year <= years; year++) {
    const index = year - 1

    const totalContributedToYear = contributions
      .slice(0, year)
      .reduce((sum, p) => sum + (isFinite(p) ? p : 0), 0)

    let valueAtYear = 0

    if (rate === 0) {
      // No interest case: future value is just the sum of contributions so far.
      valueAtYear = totalContributedToYear
    } else {
      for (let j = 0; j < year; j++) {
        const contribution = contributions[j]
        if (!isFinite(contribution)) continue
        const periods = year - (j + 1) // deposits at end of each year
        valueAtYear += contribution * Math.pow(1 + rate, periods)
      }
    }

    rows.push({
      year,
      annualSavings: contributions[index] || 0,
      totalWithInterest: valueAtYear,
    })

    if (year === years) {
      finalBalance = valueAtYear
    }
  }

  const totalSavings = contributions.reduce(
    (sum, p) => sum + (isFinite(p) ? p : 0),
    0,
  )
  const totalInterest = finalBalance - totalSavings

  const summary: Summary = {
    lastYearSavings: contributions[years - 1] || 0,
    years,
    rate: ratePercent,
    totalSavings,
    totalInterest: isFinite(totalInterest) ? totalInterest : 0,
    finalBalance: isFinite(finalBalance) ? finalBalance : 0,
  }

  return { rows, summary }
}

function App() {
  const [frequency, setFrequency] = useState<Frequency>('monthly')
  const [amountInput, setAmountInput] = useState<string>('500')
  const [yearsInput, setYearsInput] = useState<string>('20')
  const [rateInput, setRateInput] = useState<string>('4')
  const [errors, setErrors] = useState<InputErrors>({})

  const years = useMemo(() => {
    const parsed = Number(yearsInput)
    if (!Number.isFinite(parsed) || parsed <= 0) return 0
    return Math.min(parsed, 60) // sensible upper bound
  }, [yearsInput])

  const baseAmount = useMemo(() => {
    const parsed = Number(amountInput)
    if (!Number.isFinite(parsed) || parsed < 0) return 0
    return parsed
  }, [amountInput])

  const baseAnnualSavings = useMemo(
    () => (frequency === 'monthly' ? baseAmount * 12 : baseAmount),
    [frequency, baseAmount],
  )

  const rate = useMemo(() => {
    const parsed = Number(rateInput)
    if (!Number.isFinite(parsed) || parsed < 0) return 0
    return Math.min(parsed, 100)
  }, [rateInput])

  const [contributions, setContributions] = useState<number[]>([])

  // Ensure the contributions array matches the requested number of years.
  useEffect(() => {
    if (years <= 0) {
      setContributions([])
      return
    }

    setContributions((prev) => {
      const current = Array.isArray(prev) ? prev : []
      if (current.length === years) return current

      if (current.length < years) {
        const extra = Array.from({ length: years - current.length }, () =>
          baseAnnualSavings,
        )
        return [...current, ...extra]
      }

      return current.slice(0, years)
    })
  }, [years, baseAnnualSavings])

  const hasValidInputs = years > 0 && baseAnnualSavings > 0 && rate >= 0

  const { rows, summary } = useMemo(() => {
    if (!hasValidInputs || contributions.length === 0) {
      return {
        rows: [] as YearRow[],
        summary: {
          lastYearSavings: 0,
          years,
          rate,
          totalSavings: 0,
          totalInterest: 0,
          finalBalance: 0,
        } satisfies Summary,
      }
    }
    return buildSchedule(contributions, rate)
  }, [hasValidInputs, contributions, years, rate])

  const savingsValue = summary.totalSavings
  const interestValue = Math.max(0, summary.totalInterest)
  const totalForPie = savingsValue + interestValue

  const pieData =
    totalForPie > 0
      ? [
          { name: 'Savings', value: savingsValue },
          { name: 'Interest', value: interestValue },
        ]
      : []

  const savingsPercent =
    totalForPie > 0 ? (savingsValue / totalForPie) * 100 : 0
  const interestPercent =
    totalForPie > 0 ? (interestValue / totalForPie) * 100 : 0

  const handleAmountChange = (value: string) => {
    const cleaned = sanitizeNumberInput(value)
    setAmountInput(cleaned)
    const numeric = Number(cleaned)

    setErrors((prev) => ({
      ...prev,
      amount:
        cleaned.trim() === ''
          ? 'Please enter a savings amount'
          : !Number.isFinite(numeric) || numeric < 0
            ? 'Amount cannot be negative'
            : undefined,
    }))
  }

  const handleYearsChange = (value: string) => {
    const cleaned = sanitizeNumberInput(value)
    setYearsInput(cleaned)
    const numeric = Number(cleaned)

    setErrors((prev) => ({
      ...prev,
      years:
        cleaned.trim() === ''
          ? 'Please enter the savings period'
          : !Number.isFinite(numeric) || numeric <= 0
            ? 'Years must be greater than 0'
            : numeric > 60
              ? 'Maximum 60 years'
              : undefined,
    }))
  }

  const handleRateChange = (value: string) => {
    const cleaned = sanitizeNumberInput(value)
    setRateInput(cleaned)
    const numeric = Number(cleaned)

    setErrors((prev) => ({
      ...prev,
      rate:
        cleaned.trim() === ''
          ? 'Please enter an interest rate'
          : !Number.isFinite(numeric) || numeric < 0
            ? 'Rate cannot be negative'
            : numeric > 100
              ? 'Rate seems too high (max 100%)'
              : undefined,
    }))
  }

  const handleContributionChange = (yearIndex: number, value: string) => {
    const cleaned = sanitizeNumberInput(value)
    const numeric = Number(cleaned)

    setContributions((prev) => {
      const next = [...prev]
      if (!Number.isFinite(numeric) || numeric < 0) {
        return next
      }
      next[yearIndex] = numeric
      return next
    })
  }

  const handleReset = () => {
    setFrequency('monthly')
    setAmountInput('500')
    setYearsInput('20')
    setRateInput('4')
    setErrors({})
    // contributions will be re-initialised by the effect
  }

  return (
    <div className="app-root">
      <header className="app-header">
        <div>
          <h1 className="app-title">Savings &amp; Compound Interest Planner</h1>
          <p className="app-subtitle">
            Plan your long-term savings in RM with annual compounding.
          </p>
        </div>
        <span className="app-badge">RM • Annual Compounding</span>
      </header>

      <main className="app-layout">
        <section className="card card-inputs">
          <div className="card-header">
            <h2>Savings Inputs</h2>
            <p>Start with a base contribution, then fine-tune per year.</p>
          </div>

          <div className="inputs-grid">
            <div className="field">
              <label className="field-label">Savings Frequency</label>
              <div className="segmented-control" role="radiogroup">
                <button
                  type="button"
                  className={
                    frequency === 'monthly'
                      ? 'segment active'
                      : 'segment inactive'
                  }
                  onClick={() => setFrequency('monthly')}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  className={
                    frequency === 'annual'
                      ? 'segment active'
                      : 'segment inactive'
                  }
                  onClick={() => setFrequency('annual')}
                >
                  Annual
                </button>
              </div>
            </div>

            <div className="field">
              <label className="field-label">
                {frequency === 'monthly'
                  ? 'Monthly Savings Amount (RM)'
                  : 'Annual Savings Amount (RM)'}
              </label>
              <div className="field-input-wrapper">
                <span className="field-prefix">RM</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  className="field-input"
                  value={amountInput}
                  onChange={(e) => handleAmountChange(e.target.value)}
                />
              </div>
              {errors.amount && <p className="field-error">{errors.amount}</p>}
              <p className="field-hint">
                Approx. annual savings:{' '}
                <strong>{formatCurrency(baseAnnualSavings)}</strong>
              </p>
            </div>

            <div className="field">
              <label className="field-label">Savings Period (Years)</label>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={60}
                className="field-input"
                value={yearsInput}
                onChange={(e) => handleYearsChange(e.target.value)}
              />
              {errors.years && <p className="field-error">{errors.years}</p>}
            </div>

            <div className="field">
              <label className="field-label">Interest Rate (% p.a.)</label>
              <input
                type="number"
                inputMode="decimal"
                min={0}
                max={100}
                step={0.1}
                className="field-input"
                value={rateInput}
                onChange={(e) => handleRateChange(e.target.value)}
              />
              {errors.rate && <p className="field-error">{errors.rate}</p>}
            </div>
          </div>

          <div className="card-footer">
            <button type="button" className="btn-secondary" onClick={handleReset}>
              Reset to defaults
            </button>
            <p className="card-note">
              Tip: Adjust individual years in the table to model changing
              savings capacity.
            </p>
          </div>
        </section>

        <section className="card card-table">
          <div className="card-header">
            <h2>Savings Projection Table</h2>
            <p>Tap a year&apos;s savings to edit the annual contribution.</p>
          </div>

          <div className="table-wrapper">
            <table className="savings-table">
              <thead>
                <tr>
                  <th>Year</th>
                  <th>Annual Savings (RM)</th>
                  <th>Total Savings + Interest (RM)</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="table-empty">
                      Enter your savings, years, and rate to see the projection.
                    </td>
                  </tr>
                ) : (
                  rows.map((row, index) => (
                    <tr key={row.year}>
                      <td>{row.year}</td>
                      <td>
                        <div className="table-input-wrapper">
                          <span className="field-prefix">RM</span>
                          <input
                            type="number"
                            inputMode="decimal"
                            min={0}
                            className="table-input"
                            value={
                              Number.isFinite(contributions[index])
                                ? contributions[index]
                                : ''
                            }
                            onChange={(e) =>
                              handleContributionChange(index, e.target.value)
                            }
                          />
                        </div>
                      </td>
                      <td>{formatCurrency(row.totalWithInterest)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="summary-grid">
          <article className="card card-summary">
            <div className="card-header">
              <h2>Summary</h2>
              <p>Key figures at the end of year {summary.years || 0}.</p>
            </div>

            <dl className="summary-list">
              <div className="summary-item">
                <dt>Annual Savings at End of Period</dt>
                <dd>{formatCurrency(summary.lastYearSavings)}</dd>
              </div>
              <div className="summary-item">
                <dt>Savings Period</dt>
                <dd>{summary.years || 0} years</dd>
              </div>
              <div className="summary-item">
                <dt>Interest Rate</dt>
                <dd>{summary.rate.toFixed(2)}% p.a.</dd>
              </div>
              <div className="summary-item">
                <dt>Total Savings (Principal)</dt>
                <dd>{formatCurrency(summary.totalSavings)}</dd>
              </div>
              <div className="summary-item">
                <dt>Total Interest</dt>
                <dd>{formatCurrency(summary.totalInterest)}</dd>
              </div>
              <div className="summary-item highlight">
                <dt>Total Savings + Interest</dt>
                <dd>{formatCurrency(summary.finalBalance)}</dd>
              </div>
            </dl>
          </article>

          <article className="card card-chart">
            <div className="card-header">
              <h2>Savings vs Interest</h2>
              <p>Visual breakdown of your final balance.</p>
            </div>

            {pieData.length === 0 ? (
              <div className="chart-empty">
                Enter some values to see how much of your final amount comes
                from savings vs interest.
              </div>
            ) : (
              <>
                <div className="chart-container">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius="80%"
                        label={({ name, percent }) =>
                          `${(percent * 100).toFixed(0)}% ${name}`
                        }
                      >
                        {pieData.map((entry, index) => (
                          <Cell
                            key={`cell-${entry.name}`}
                            fill={PIE_COLORS[index % PIE_COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value: number) => formatCurrency(value)}
                      />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="chart-legend-extra">
                  <p>
                    <span className="dot dot-savings" />
                    <strong>
                      {savingsPercent.toFixed(0)}% Savings
                    </strong>{' '}
                    ({formatCurrency(savingsValue)})
                  </p>
                  <p>
                    <span className="dot dot-interest" />
                    <strong>
                      {interestPercent.toFixed(0)}% Interest
                    </strong>{' '}
                    ({formatCurrency(interestValue)})
                  </p>
                </div>
              </>
            )}
          </article>
        </section>
      </main>
    </div>
  )
}

export default App
