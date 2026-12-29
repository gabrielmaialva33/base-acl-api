import { BaseMail } from '@adonisjs/mail'
import type User from '#modules/user/models/user'
import env from '#start/env'

export default class VerifyEmailNotification extends BaseMail {
  subject = 'Verify your email address'

  constructor(
    private user: User,
    private token: string
  ) {
    super()
  }

  /**
   * The "prepare" method is called automatically when
   * the email is sent or queued.
   */
  prepare() {
    const verificationUrl = `${env.get('APP_URL', 'http://localhost:3333')}/api/v1/verify-email?token=${this.token}`

    const appName = env.get('SMTP_FROM_NAME', 'ACL API')

    // Set the sender of the email
    this.message.from(env.get('SMTP_FROM_ADDRESS', 'noreply@example.com'), appName)

    // Set the recipient of the email
    this.message.to(this.user.email, this.user.full_name)

    const state = { user: this.user, verificationUrl, appName }
    this.message.htmlView('emails/verify_email_html', state)
    this.message.textView('emails/verify_email_text', state)
  }
}
