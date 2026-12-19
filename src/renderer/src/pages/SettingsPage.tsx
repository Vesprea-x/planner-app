import { useEffect, useState } from 'react'
import { Alert, Spin } from 'antd'
import { Link } from 'react-router-dom'
import { PLANNER_SCOPES, type PlannerScope } from '../../../shared/presets'
import {
  effectivePlannerScopes,
  type CreateHabitInput,
  type CreateRewardInput,
  type HabitOverview,
  type HabitRecord,
  type RewardRecord
} from '../../../shared/habits'

const SCOPE_LABELS: Readonly<Record<PlannerScope, string>> = {
  daily: '每日',
  weekly: '每周',
  monthly: '每月',
  yearly: '每年'
}

const REWARD_PERIOD_OPTIONS: ReadonlyArray<{ value: PlannerScope; label: string }> = [
  { value: 'daily', label: '每天' },
  { value: 'weekly', label: '每周' },
  { value: 'monthly', label: '每月' },
  { value: 'yearly', label: '每年' }
]

type HabitEditing = 'new' | HabitRecord | null
type RewardEditing = 'new' | RewardRecord | null

export function SettingsPage() {
  const [overview, setOverview] = useState<HabitOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)
  const [habitEditing, setHabitEditing] = useState<HabitEditing>(null)
  const [rewardEditing, setRewardEditing] = useState<RewardEditing>(null)
  const [pageError, setPageError] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    async function load(): Promise<void> {
      setLoading(true)
      setError(null)
      try {
        if (!window.planner) {
          throw new Error('未检测到桌面桥接接口')
        }
        const result = await window.planner.habits.getOverview()
        if (!result.ok) {
          throw new Error(result.error.message)
        }
        if (active) {
          setOverview(result.data)
        }
      } catch (cause) {
        if (active) {
          setError(cause instanceof Error ? cause.message : '习惯设置加载失败')
        }
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    void load()
    return () => {
      active = false
    }
  }, [reloadToken])

  async function deleteHabit(habit: HabitRecord): Promise<void> {
    if (!window.confirm(`删除习惯“${habit.name}”后，它的打卡记录和每日重点也会一并删除。继续吗？`)) {
      return
    }
    setPageError(null)
    const result = await window.planner.habits.delete(habit.id)
    if (!result.ok) {
      setPageError(result.error.message)
      return
    }
    setOverview(result.data)
    if (habitEditing !== 'new' && habitEditing?.id === habit.id) {
      setHabitEditing(null)
    }
  }

  async function deleteReward(reward: RewardRecord): Promise<void> {
    if (!window.confirm(`删除奖励“${reward.text}”吗？`)) {
      return
    }
    setPageError(null)
    const result = await window.planner.rewards.delete(reward.id)
    if (!result.ok) {
      setPageError(result.error.message)
      return
    }
    setOverview(result.data)
    if (rewardEditing !== 'new' && rewardEditing?.id === reward.id) {
      setRewardEditing(null)
    }
  }

  function overviewUpdated(next: HabitOverview): void {
    setOverview(next)
    setPageError(null)
    setHabitEditing(null)
    setRewardEditing(null)
  }

  return (
    <section className="page-surface period-page settings-page" data-testid="settings-page">
      <header className="page-heading">
        <div>
          <p className="page-kicker">计划本设置</p>
          <h2 className="page-title" data-testid="page-title">
            设置
          </h2>
          <p className="page-lead">把习惯和奖励的规则写清楚，剩下的交给每一天。</p>
        </div>
        <div className="page-heading-side">
          <span className="page-flower" aria-hidden="true">
            ✿
          </span>
          <Link to="/" className="period-back" data-testid="back-home">
            回到首页日历
          </Link>
        </div>
      </header>

      {pageError && (
        <Alert
          className="settings-page-error"
          type="error"
          showIcon
          message="操作没有完成"
          description={pageError}
          closable
          onClose={() => setPageError(null)}
        />
      )}

      {loading ? (
        <div className="period-panel period-loading-panel" data-testid="settings-loading">
          <Spin />
          <span>正在整理设置…</span>
        </div>
      ) : error || !overview ? (
        <div className="period-panel period-error-panel" data-testid="settings-error">
          <Alert
            type="error"
            showIcon
            message="设置加载失败"
            description={error ?? '没有取到习惯和奖励数据'}
          />
          <button
            type="button"
            className="period-action-button"
            onClick={() => setReloadToken((value) => value + 1)}
          >
            重新加载
          </button>
        </div>
      ) : (
        <div className="settings-grid">
          <section className="period-panel settings-panel" data-testid="habit-settings-panel">
            <header className="period-panel-heading">
              <div>
                <p className="period-panel-kicker">每天在坚持的事情</p>
                <h3>习惯管理</h3>
              </div>
              <div className="period-panel-aside">
                <button
                  type="button"
                  className="period-action-button"
                  data-testid="habit-add"
                  onClick={() => {
                    setRewardEditing(null)
                    setHabitEditing('new')
                  }}
                >
                  新增习惯
                </button>
              </div>
            </header>

            {habitEditing !== null && (
              <HabitEditor
                key={habitEditing === 'new' ? 'new-habit' : `habit-${habitEditing.id}`}
                initial={habitEditing === 'new' ? undefined : habitEditing}
                rewards={overview.rewards}
                onCancel={() => setHabitEditing(null)}
                onSaved={overviewUpdated}
              />
            )}

            {overview.habits.length === 0 ? (
              <div className="period-empty-notebook" data-testid="habits-empty">
                <span />
                <span />
                <span />
                <p>还没有习惯。先写下一个你想每天照看的小事情。</p>
              </div>
            ) : (
              <div className="settings-list" data-testid="habit-settings-list">
                {overview.habits.map((habit) => {
                  const boundRewards = overview.rewards.filter((reward) =>
                    habit.rewardIds.includes(reward.id)
                  )
                  return (
                    <article
                      className="settings-item"
                      data-testid={`habit-row-${habit.id}`}
                      key={habit.id}
                    >
                      <div className="settings-item-main">
                        <h4>{habit.name}</h4>
                        <div className="settings-chip-row">
                          {effectivePlannerScopes(habit.scope).map((scope) => (
                            <span className="settings-chip" key={scope}>
                              {SCOPE_LABELS[scope]}
                            </span>
                          ))}
                        </div>
                        <p className="settings-item-meta">
                          休息额度：每日 {habit.restAllowance.daily} / 每周{' '}
                          {habit.restAllowance.weekly} / 每月 {habit.restAllowance.monthly} / 每年{' '}
                          {habit.restAllowance.yearly}
                        </p>
                        {boundRewards.length > 0 && (
                          <p className="settings-item-meta">
                            绑定奖励：{boundRewards.map((reward) => reward.text).join('、')}
                          </p>
                        )}
                      </div>
                      <div className="settings-item-actions">
                        <button
                          type="button"
                          className="settings-link-button"
                          data-testid={`habit-edit-${habit.id}`}
                          onClick={() => {
                            setRewardEditing(null)
                            setHabitEditing(habit)
                          }}
                        >
                          编辑
                        </button>
                        <button
                          type="button"
                          className="settings-link-button is-danger"
                          data-testid={`habit-delete-${habit.id}`}
                          onClick={() => void deleteHabit(habit)}
                        >
                          删除
                        </button>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </section>

          <section className="period-panel settings-panel" data-testid="reward-settings-panel">
            <header className="period-panel-heading">
              <div>
                <p className="period-panel-kicker">坚持之后的约定</p>
                <h3>奖励管理</h3>
              </div>
              <div className="period-panel-aside">
                <button
                  type="button"
                  className="period-action-button"
                  data-testid="reward-add"
                  onClick={() => {
                    setHabitEditing(null)
                    setRewardEditing('new')
                  }}
                >
                  新增奖励
                </button>
              </div>
            </header>

            {rewardEditing !== null && (
              <RewardEditor
                key={rewardEditing === 'new' ? 'new-reward' : `reward-${rewardEditing.id}`}
                initial={rewardEditing === 'new' ? undefined : rewardEditing}
                habits={overview.habits}
                onCancel={() => setRewardEditing(null)}
                onSaved={overviewUpdated}
              />
            )}

            {overview.rewards.length === 0 ? (
              <div className="period-empty-notebook" data-testid="rewards-empty">
                <span />
                <span />
                <span />
                <p>还没有奖励。写下一句完成了全勤之后想对自己说的话。</p>
              </div>
            ) : (
              <div className="settings-list" data-testid="reward-settings-list">
                {overview.rewards.map((reward) => {
                  const boundHabits = overview.habits.filter((habit) =>
                    reward.habitIds.includes(habit.id)
                  )
                  return (
                    <article
                      className="settings-item"
                      data-testid={`reward-row-${reward.id}`}
                      key={reward.id}
                    >
                      <div className="settings-item-main">
                        <h4>{reward.text}</h4>
                        <div className="settings-chip-row">
                          <span className="settings-chip">
                            {REWARD_PERIOD_OPTIONS.find((item) => item.value === reward.period)?.label}
                          </span>
                          <span className="settings-chip">
                            {reward.requireAll ? '全部相关习惯全勤' : '任一相关习惯全勤'}
                          </span>
                        </div>
                        <p className="settings-item-meta">
                          绑定习惯：
                          {boundHabits.length > 0
                            ? boundHabits.map((habit) => habit.name).join('、')
                            : '尚未绑定'}
                        </p>
                      </div>
                      <div className="settings-item-actions">
                        <button
                          type="button"
                          className="settings-link-button"
                          data-testid={`reward-edit-${reward.id}`}
                          onClick={() => {
                            setHabitEditing(null)
                            setRewardEditing(reward)
                          }}
                        >
                          编辑
                        </button>
                        <button
                          type="button"
                          className="settings-link-button is-danger"
                          data-testid={`reward-delete-${reward.id}`}
                          onClick={() => void deleteReward(reward)}
                        >
                          删除
                        </button>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </section>
        </div>
      )}

      <p className="settings-footnote">主题、备份和导出将在后续阶段接入这一页。</p>
    </section>
  )
}

function HabitEditor({
  initial,
  rewards,
  onCancel,
  onSaved
}: {
  initial?: HabitRecord
  rewards: readonly RewardRecord[]
  onCancel: () => void
  onSaved: (overview: HabitOverview) => void
}) {
  const [name, setName] = useState(initial?.name ?? '')
  const [scopes, setScopes] = useState<PlannerScope[]>(
    initial ? effectivePlannerScopes(initial.scope) : ['daily']
  )
  const [restAllowance, setRestAllowance] = useState({
    daily: initial?.restAllowance.daily ?? 0,
    weekly: initial?.restAllowance.weekly ?? 0,
    monthly: initial?.restAllowance.monthly ?? 0,
    yearly: initial?.restAllowance.yearly ?? 0
  })
  const [rewardIds, setRewardIds] = useState<number[]>(initial?.rewardIds ?? [])
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  function toggleScope(scope: PlannerScope): void {
    const lower = effectivePlannerScopes([scope])
    if (scopes.includes(scope)) {
      const next = scopes.filter((item) => !lower.includes(item))
      setScopes(next)
      setRewardIds((ids) =>
        ids.filter((id) => {
          const reward = rewards.find((item) => item.id === id)
          return reward ? effectivePlannerScopes(next).includes(reward.period) : false
        })
      )
      return
    }
    const next = effectivePlannerScopes([...scopes, scope])
    setScopes(next)
  }

  function setAllowance(scope: PlannerScope, raw: string): void {
    const parsed = Number(raw)
    setRestAllowance((current) => ({
      ...current,
      [scope]: Number.isFinite(parsed) ? Math.max(0, Math.trunc(parsed)) : 0
    }))
  }

  function toggleReward(rewardId: number): void {
    setRewardIds((ids) =>
      ids.includes(rewardId) ? ids.filter((id) => id !== rewardId) : [...ids, rewardId]
    )
  }

  async function submit(): Promise<void> {
    setError(null)
    if (!name.trim()) {
      setError('请先给习惯起个名字。')
      return
    }
    if (scopes.length === 0) {
      setError('至少选择一个周期。')
      return
    }
    if (PLANNER_SCOPES.some((scope) => !Number.isInteger(restAllowance[scope]) || restAllowance[scope] < 0)) {
      setError('休息额度必须是大于等于 0 的整数。')
      return
    }
    const input: CreateHabitInput = {
      name: name.trim(),
      scope: scopes,
      restAllowance,
      rewardIds
    }
    setSaving(true)
    try {
      const result =
        initial !== undefined
          ? await window.planner.habits.update({ ...input, id: initial.id })
          : await window.planner.habits.create(input)
      if (!result.ok) {
        setError(result.error.message)
        return
      }
      onSaved(result.data)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      className="settings-editor"
      data-testid="habit-editor"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <h4>{initial ? `编辑习惯：${initial.name}` : '新增习惯'}</h4>
      <label className="settings-field">
        <span>习惯名称</span>
        <input
          data-testid="habit-name-input"
          value={name}
          maxLength={40}
          placeholder="例如：读书"
          onChange={(event) => setName(event.target.value)}
        />
      </label>

      <fieldset className="settings-fieldset">
        <legend>周期（勾选高周期会包含更小的周期）</legend>
        <div className="settings-check-grid">
          {PLANNER_SCOPES.map((scope) => {
            const lower = effectivePlannerScopes([scope])
            const disabled = scopes.some(
              (item) => item !== scope && effectivePlannerScopes([item]).includes(scope)
            )
            return (
              <label className="settings-check" key={scope}>
                <input
                  type="checkbox"
                  data-testid={`habit-scope-${scope}`}
                  checked={scopes.includes(scope) || (disabled && scopes.includes(scope))}
                  disabled={disabled}
                  onChange={() => toggleScope(scope)}
                />
                <span>
                  {SCOPE_LABELS[scope]}
                  {lower.length > 1 ? `（含${lower.slice(0, -1).map((item) => SCOPE_LABELS[item]).join('、')}）` : ''}
                </span>
              </label>
            )
          })}
        </div>
      </fieldset>

      <fieldset className="settings-fieldset">
        <legend>各周期休息额度（天）</legend>
        <div className="settings-allowance-grid">
          {PLANNER_SCOPES.map((scope) => (
            <label className="settings-allowance" key={scope}>
              <span>{SCOPE_LABELS[scope]}</span>
              <input
                type="number"
                min={0}
                step={1}
                data-testid={`habit-allowance-${scope}`}
                value={restAllowance[scope]}
                onChange={(event) => setAllowance(scope, event.target.value)}
              />
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="settings-fieldset">
        <legend>绑定奖励（只显示与周期匹配的奖励）</legend>
        {rewards.length === 0 ? (
          <p className="settings-hint">还没有奖励，可以先去右侧或下方新增一个奖励。</p>
        ) : (
          <div className="settings-check-list">
            {rewards.map((reward) => {
              const compatible = effectivePlannerScopes(scopes).includes(reward.period)
              return (
                <label className={`settings-check${compatible ? '' : ' is-disabled'}`} key={reward.id}>
                  <input
                    type="checkbox"
                    data-testid={`habit-reward-${reward.id}`}
                    checked={compatible && rewardIds.includes(reward.id)}
                    disabled={!compatible}
                    onChange={() => toggleReward(reward.id)}
                  />
                  <span>
                    {reward.text}（{REWARD_PERIOD_OPTIONS.find((item) => item.value === reward.period)?.label}）
                  </span>
                </label>
              )
            })}
          </div>
        )}
      </fieldset>

      {error && (
        <div className="settings-form-error" role="alert" data-testid="habit-form-error">
          {error}
        </div>
      )}

      <div className="settings-editor-actions">
        <button
          type="submit"
          className="period-action-button"
          data-testid="habit-save"
          disabled={saving}
        >
          {saving ? '保存中…' : '保存习惯'}
        </button>
        <button
          type="button"
          className="settings-link-button"
          data-testid="habit-cancel"
          onClick={onCancel}
        >
          取消
        </button>
      </div>
    </form>
  )
}

function RewardEditor({
  initial,
  habits,
  onCancel,
  onSaved
}: {
  initial?: RewardRecord
  habits: readonly HabitRecord[]
  onCancel: () => void
  onSaved: (overview: HabitOverview) => void
}) {
  const [text, setText] = useState(initial?.text ?? '')
  const [period, setPeriod] = useState<PlannerScope>(initial?.period ?? 'weekly')
  const [requireAll, setRequireAll] = useState(initial?.requireAll ?? true)
  const [habitIds, setHabitIds] = useState<number[]>(initial?.habitIds ?? [])
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  function updatePeriod(nextPeriod: PlannerScope): void {
    setPeriod(nextPeriod)
    setHabitIds((ids) =>
      ids.filter((id) => {
        const habit = habits.find((item) => item.id === id)
        return habit ? effectivePlannerScopes(habit.scope).includes(nextPeriod) : false
      })
    )
  }

  function toggleHabit(habitId: number): void {
    setHabitIds((ids) =>
      ids.includes(habitId) ? ids.filter((id) => id !== habitId) : [...ids, habitId]
    )
  }

  async function submit(): Promise<void> {
    setError(null)
    if (!text.trim()) {
      setError('请先写下奖励内容。')
      return
    }
    const input: CreateRewardInput = {
      text: text.trim(),
      period,
      requireAll,
      habitIds
    }
    setSaving(true)
    try {
      const result =
        initial !== undefined
          ? await window.planner.rewards.update({ ...input, id: initial.id })
          : await window.planner.rewards.create(input)
      if (!result.ok) {
        setError(result.error.message)
        return
      }
      onSaved(result.data)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      className="settings-editor"
      data-testid="reward-editor"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <h4>{initial ? `编辑奖励：${initial.text}` : '新增奖励'}</h4>
      <label className="settings-field">
        <span>奖励内容</span>
        <input
          data-testid="reward-text-input"
          value={text}
          maxLength={80}
          placeholder="例如：周末去吃一顿好的"
          onChange={(event) => setText(event.target.value)}
        />
      </label>

      <div className="settings-two-fields">
        <label className="settings-field">
          <span>判定周期</span>
          <select
            data-testid="reward-period-select"
            value={period}
            onChange={(event) => updatePeriod(event.target.value as PlannerScope)}
          >
            {PLANNER_SCOPES.map((scope) => (
              <option key={scope} value={scope}>
                {SCOPE_LABELS[scope]}
              </option>
            ))}
          </select>
        </label>
        <label className="settings-check settings-check-inline">
          <input
            type="checkbox"
            data-testid="reward-require-all"
            checked={requireAll}
            onChange={(event) => setRequireAll(event.target.checked)}
          />
          <span>所有相关习惯都全勤才显示</span>
        </label>
      </div>

      <fieldset className="settings-fieldset">
        <legend>绑定习惯（只显示能按该周期统计的习惯）</legend>
        {habits.length === 0 ? (
          <p className="settings-hint">还没有习惯，可以先创建一个习惯。</p>
        ) : (
          <div className="settings-check-list">
            {habits.map((habit) => {
              const compatible = effectivePlannerScopes(habit.scope).includes(period)
              return (
                <label className={`settings-check${compatible ? '' : ' is-disabled'}`} key={habit.id}>
                  <input
                    type="checkbox"
                    data-testid={`reward-habit-${habit.id}`}
                    checked={compatible && habitIds.includes(habit.id)}
                    disabled={!compatible}
                    onChange={() => toggleHabit(habit.id)}
                  />
                  <span>{habit.name}</span>
                </label>
              )
            })}
          </div>
        )}
      </fieldset>

      {error && (
        <div className="settings-form-error" role="alert" data-testid="reward-form-error">
          {error}
        </div>
      )}

      <div className="settings-editor-actions">
        <button
          type="submit"
          className="period-action-button"
          data-testid="reward-save"
          disabled={saving}
        >
          {saving ? '保存中…' : '保存奖励'}
        </button>
        <button
          type="button"
          className="settings-link-button"
          data-testid="reward-cancel"
          onClick={onCancel}
        >
          取消
        </button>
      </div>
    </form>
  )
}
