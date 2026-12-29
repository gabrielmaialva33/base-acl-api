import '@adonisjs/core/types/http'

type ParamValue = string | number | bigint | boolean

export type ScannedRoutes = {
  ALL: {
    'drive.fs.serve': { paramsTuple: [...ParamValue[]]; params: {'*': ParamValue[]} }
    'public.health': { paramsTuple?: []; params?: {} }
    'role.list': { paramsTuple?: []; params?: {} }
    'role.attach': { paramsTuple?: []; params?: {} }
    'me.me.profile': { paramsTuple?: []; params?: {} }
    'me.me.permissions': { paramsTuple?: []; params?: {} }
    'me.me.roles': { paramsTuple?: []; params?: {} }
    'email_verification.verify': { paramsTuple?: []; params?: {} }
    'email_verification.resend': { paramsTuple?: []; params?: {} }
    'user.paginate': { paramsTuple?: []; params?: {} }
    'user.get': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'user.create': { paramsTuple?: []; params?: {} }
    'user.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'user.delete': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'session.signIn': { paramsTuple?: []; params?: {} }
    'session.signUp': { paramsTuple?: []; params?: {} }
    'session.refresh': { paramsTuple?: []; params?: {} }
    'files.upload': { paramsTuple?: []; params?: {} }
    'permission.list': { paramsTuple?: []; params?: {} }
    'permission.create': { paramsTuple?: []; params?: {} }
    'permission.syncRole': { paramsTuple?: []; params?: {} }
    'permission.attachRole': { paramsTuple?: []; params?: {} }
    'permission.detachRole': { paramsTuple?: []; params?: {} }
    'permission.syncUser': { paramsTuple?: []; params?: {} }
    'permission.userPermissions': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'permission.checkUser': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
  }
  GET: {
    'drive.fs.serve': { paramsTuple: [...ParamValue[]]; params: {'*': ParamValue[]} }
    'public.health': { paramsTuple?: []; params?: {} }
    'role.list': { paramsTuple?: []; params?: {} }
    'me.me.profile': { paramsTuple?: []; params?: {} }
    'me.me.permissions': { paramsTuple?: []; params?: {} }
    'me.me.roles': { paramsTuple?: []; params?: {} }
    'email_verification.verify': { paramsTuple?: []; params?: {} }
    'user.paginate': { paramsTuple?: []; params?: {} }
    'user.get': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'permission.list': { paramsTuple?: []; params?: {} }
    'permission.userPermissions': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
  }
  HEAD: {
    'drive.fs.serve': { paramsTuple: [...ParamValue[]]; params: {'*': ParamValue[]} }
    'public.health': { paramsTuple?: []; params?: {} }
    'role.list': { paramsTuple?: []; params?: {} }
    'me.me.profile': { paramsTuple?: []; params?: {} }
    'me.me.permissions': { paramsTuple?: []; params?: {} }
    'me.me.roles': { paramsTuple?: []; params?: {} }
    'email_verification.verify': { paramsTuple?: []; params?: {} }
    'user.paginate': { paramsTuple?: []; params?: {} }
    'user.get': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'permission.list': { paramsTuple?: []; params?: {} }
    'permission.userPermissions': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
  }
  PUT: {
    'role.attach': { paramsTuple?: []; params?: {} }
    'user.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'permission.syncRole': { paramsTuple?: []; params?: {} }
    'permission.attachRole': { paramsTuple?: []; params?: {} }
    'permission.detachRole': { paramsTuple?: []; params?: {} }
    'permission.syncUser': { paramsTuple?: []; params?: {} }
  }
  POST: {
    'email_verification.resend': { paramsTuple?: []; params?: {} }
    'user.create': { paramsTuple?: []; params?: {} }
    'session.signIn': { paramsTuple?: []; params?: {} }
    'session.signUp': { paramsTuple?: []; params?: {} }
    'session.refresh': { paramsTuple?: []; params?: {} }
    'files.upload': { paramsTuple?: []; params?: {} }
    'permission.create': { paramsTuple?: []; params?: {} }
    'permission.checkUser': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
  }
  DELETE: {
    'user.delete': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
  }
}
declare module '@adonisjs/core/types/http' {
  export interface RoutesList extends ScannedRoutes {}
}