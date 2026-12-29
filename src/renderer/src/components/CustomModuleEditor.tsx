import { useState } from 'react'
import {
  CUSTOM_MODULE_FIELD_TYPES,
  MAX_MODULE_DESCRIPTION_LENGTH,
  MAX_MODULE_NAME_LENGTH,
  type CreateCustomModuleInput,
  type CustomModuleFieldType,
  type ModuleDefinition,
  type UpdateModuleDefinitionInput
} from '../../../shared/modules'

const CUSTOM_FIELD_TYPE_LABELS: Readonly<Record<CustomModuleFieldType, string>> = {
  text: '单行文本',
  textarea: '多行文本',
  number: '数字',
  date: '日期'
}

interface CustomModuleFieldDraft {
  label: string
  type: CustomModuleFieldType
  required: boolean
}

export function CustomModuleEditor({
  initialModule,
  onCancel,
  onSaved
}: {
  initialModule?: ModuleDefinition
  onCancel: () => void
  onSaved: (modules: ModuleDefinition[]) => void
}) {
  const editing = Boolean(initialModule)
  const [name, setName] = useState(initialModule?.name ?? '')
  const [description, setDescription] = useState(initialModule?.description ?? '')
  const [fields, setFields] = useState<CustomModuleFieldDraft[]>([
    { label: '', type: 'text', required: false }
  ])
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  function updateField(index: number, patch: Partial<CustomModuleFieldDraft>): void {
    setFields((current) =>
      current.map((field, fieldIndex) =>
        fieldIndex === index ? { ...field, ...patch } : field
      )
    )
  }

  function removeField(index: number): void {
    setFields((current) => current.filter((_, fieldIndex) => fieldIndex !== index))
  }

  function addField(): void {
    if (fields.length >= 20) {
      setError('自定义字段最多 20 个')
      return
    }
    setFields((current) => [...current, { label: '', type: 'text', required: false }])
  }

  async function submit(): Promise<void> {
    setError(null)
    setSaving(true)
    try {
      if (editing && initialModule) {
        const input: UpdateModuleDefinitionInput = {
          moduleKey: initialModule.key,
          name: name.trim(),
          description: description.trim()
        }
        const result = await window.planner.modules.updateModuleDefinition(input)
        if (!result.ok) {
          setError(result.error.message)
          return
        }
        onSaved(result.data)
        return
      }
      const trimmedDescription = description.trim()
      const input: CreateCustomModuleInput = {
        name: name.trim(),
        ...(trimmedDescription ? { description: trimmedDescription } : {}),
        fields: fields.map((field) => ({
          label: field.label.trim(),
          type: field.type,
          required: field.required
        }))
      }
      const result = await window.planner.modules.createCustomModule(input)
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
    <div className="module-modal-backdrop" data-testid="custom-module-modal-backdrop">
      <div
        className="module-modal custom-module-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="custom-module-modal-title"
        data-testid="custom-module-modal"
      >
        <form
          className="custom-module-form"
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
        >
          <h3 id="custom-module-modal-title">{editing ? '编辑记录模块' : '添加记录模块'}</h3>

          <label className="settings-field">
            <span>模块名称</span>
            <input
              type="text"
              value={name}
              maxLength={MAX_MODULE_NAME_LENGTH}
              placeholder="例如：咖啡、宠物、种植"
              data-testid="custom-module-name-input"
              onChange={(event) => setName(event.target.value)}
              autoFocus
            />
          </label>

          <label className="settings-field">
            <span>模块描述</span>
            <textarea
              rows={2}
              value={description}
              maxLength={MAX_MODULE_DESCRIPTION_LENGTH}
              data-testid="custom-module-description-input"
              onChange={(event) => setDescription(event.target.value)}
            />
          </label>

          {!editing && (
            <>
              <div className="custom-module-fields-heading">
                <span>自定义字段</span>
                <button
                  type="button"
                  className="settings-link-button"
                  data-testid="custom-module-add-field"
                  disabled={fields.length >= 20}
                  onClick={addField}
                >
                  添加字段
                </button>
              </div>

              <div className="custom-module-fields" data-testid="custom-module-fields">
                {fields.map((field, index) => (
                  <div
                    className="custom-module-field-row"
                    data-testid={`custom-module-field-row-${index}`}
                    key={index}
                  >
                    <label className="settings-field custom-module-field-name">
                      <span>字段名称</span>
                      <input
                        type="text"
                        value={field.label}
                        maxLength={30}
                        placeholder={`字段 ${index + 1} 名称`}
                        data-testid={`custom-module-field-label-${index}`}
                        onChange={(event) => updateField(index, { label: event.target.value })}
                      />
                    </label>
                    <label className="settings-field custom-module-field-type">
                      <span>字段类型</span>
                      <select
                        value={field.type}
                        data-testid={`custom-module-field-type-${index}`}
                        onChange={(event) =>
                          updateField(index, { type: event.target.value as CustomModuleFieldType })
                        }
                      >
                        {CUSTOM_MODULE_FIELD_TYPES.map((type) => (
                          <option value={type} key={type}>
                            {CUSTOM_FIELD_TYPE_LABELS[type]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="settings-check custom-module-field-required">
                      <input
                        type="checkbox"
                        checked={field.required}
                        data-testid={`custom-module-field-required-${index}`}
                        onChange={(event) => updateField(index, { required: event.target.checked })}
                      />
                      <span>必填</span>
                    </label>
                    <button
                      type="button"
                      className="settings-link-button is-danger custom-module-field-remove"
                      data-testid={`custom-module-field-remove-${index}`}
                      onClick={() => removeField(index)}
                    >
                      移除字段
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}

          {error && (
            <div
              className="module-form-error"
              role="alert"
              data-testid="custom-module-form-error"
            >
              {error}
            </div>
          )}

          <div className="module-modal-actions">
            <button
              type="button"
              className="settings-link-button"
              data-testid="custom-module-cancel"
              disabled={saving}
              onClick={onCancel}
            >
              取消
            </button>
            <button
              type="submit"
              className="period-action-button"
              data-testid="custom-module-save"
              disabled={saving}
            >
              {saving ? '保存中…' : '保存模块'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
