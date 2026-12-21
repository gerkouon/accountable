/** Field checks shared by the forms. They match the server's rules, and the server stays the authority. */

const WEB_ADDRESS = /^(https?:\/\/)?([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(:\d+)?(\/\S*)?$/i
const EMAIL_ADDRESS = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

export const isWebAddress = (value: string) => WEB_ADDRESS.test(value)
export const isEmailAddress = (value: string) => EMAIL_ADDRESS.test(value)
