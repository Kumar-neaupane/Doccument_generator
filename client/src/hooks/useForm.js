import { useCallback, useMemo, useState } from 'react'

export function useForm(initialValues, validate) {
  const [values, setValues] = useState(() => ({ ...initialValues }))
  const [touched, setTouched] = useState({})

  const errors = useMemo(() => validate(values), [validate, values])

  const handleChange = useCallback((event) => {
    const { name, value, type, checked } = event.target
    setValues((previous) => ({
      ...previous,
      [name]: type === 'checkbox' ? checked : value,
    }))
  }, [])

  const handleBlur = useCallback((event) => {
    const { name } = event.target
    setTouched((previous) => ({ ...previous, [name]: true }))
  }, [])

  const setFieldValue = useCallback((name, value) => {
    setValues((previous) => ({ ...previous, [name]: value }))
  }, [])

  const touchAll = useCallback(() => {
    setTouched(
      Object.keys(values).reduce((accumulator, key) => {
        accumulator[key] = true
        return accumulator
      }, {}),
    )
  }, [values])

  const reset = useCallback(
    (nextValues = initialValues) => {
      setValues({ ...nextValues })
      setTouched({})
    },
    [initialValues],
  )

  return {
    values,
    errors,
    touched,
    handleChange,
    handleBlur,
    setFieldValue,
    touchAll,
    reset,
    isValid: Object.keys(errors).length === 0,
  }
}

export default useForm
