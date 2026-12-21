// A task date represents the whole local calendar day. Store the date at UTC midnight.
export function localDay(date = new Date()) {
  const parts = [date.getFullYear(), date.getMonth() + 1, date.getDate()]
  return parts.map(n => String(n).padStart(2, '0')).join('-')
}
export function overdue(task, today = localDay()) {
  return Boolean(task.due_date && task.status !== 'done' && task.due_date.slice(0, 10) < today)
}
export const displayDay = value => new Date(value.slice(0, 10) + 'T12:00:00').toLocaleDateString()
export function prepareRecord(form) {
  const body = { ...form }
  for (const key of ['contact_id','client_user_id','lead_id','assigned_to','expected_close_date','close_date']) {
    if (body[key] === '') body[key] = null
  }
  if ('due_date' in body) body.due_date = body.due_date ? body.due_date + 'T00:00:00.000Z' : null
  if ('value' in body) body.value = Number(body.value || 0)
  if ('probability' in body) body.probability = body.probability === '' ? 50 : Number(body.probability)
  for (const field of ['title','name','email']) {
    if (typeof body[field] === 'string') body[field] = body[field].trim()
  }
  return body
}
