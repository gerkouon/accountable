/** Field checks shared by the forms. They match the server's rules, and the server stays the authority. */

// Letters and digits of any alphabet (münchen.de), then an optional port, path, query or fragment.
const WEB_ADDRESS = /^(https?:\/\/)?([\p{L}\p{N}]([\p{L}\p{N}-]*[\p{L}\p{N}])?\.)+\p{L}{2,}(:\d+)?([/?#]\S*)?$/iu
const EMAIL_ADDRESS = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

export const isWebAddress = (value: string) => WEB_ADDRESS.test(value)
export const isEmailAddress = (value: string) => EMAIL_ADDRESS.test(value)
