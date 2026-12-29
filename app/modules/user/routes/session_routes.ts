import router from '@adonisjs/core/services/router'
import { apiThrottle, authThrottle } from '#start/limiter'

const SessionsController = () => import('#modules/user/controllers/sessions_controller')

router
  .group(() => {
    router.post('/sign-in', [SessionsController, 'signIn']).as('session.signIn').use(authThrottle)

    router.post('/sign-up', [SessionsController, 'signUp']).as('session.signUp').use(authThrottle)

    router.post('/refresh', [SessionsController, 'refresh']).as('session.refresh').use(apiThrottle)
  })
  .prefix('/api/v1/sessions')
