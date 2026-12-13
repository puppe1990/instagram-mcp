/** Web app id from logged-in www.instagram.com (Polaris). Same as ig-md. */
export const IG_APP_ID = '936619743392459'
export const IG_ASBD_ID = '359341'
export const IG_ORIGIN = 'https://www.instagram.com'
export const IG_UPLOAD_ORIGIN = 'https://i.instagram.com'
export const CHROME_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36'

/** Relay doc_ids from www.instagram.com (profile grid 2026-12-08). They rotate. */
export const DOC_IDS = {
  posts: '28799618243050172',
  postsPage: '29059488230420563',
  profilePic: '28293585443628449',
}

export const FRIENDLY = {
  posts: 'PolarisProfilePostsQuery',
  postsPage: 'PolarisProfilePostsTabContentQuery_connection',
  profilePic: 'PolarisUserActionSetProfilePicMutation',
}

export const POST_RELAY_FLAGS = {
  __relay_internal__pv__PolarisProductTagIndicatorEnabledrelayprovider: true,
  __relay_internal__pv__PolarisLinksInMediaEnabledrelayprovider: false,
  __relay_internal__pv__PolarisMultiCaptionCarouselEnabledrelayprovider: true,
  __relay_internal__pv__PolarisShortDramaEnabledrelayprovider: true,
  __relay_internal__pv__PolarisSEOIsCrawlerrelayprovider: false,
  __relay_internal__pv__PolarisThreadsStyleCommentsEnabledrelayprovider: false,
  __relay_internal__pv__PolarisReelsRecoDebugOverlayEnabledrelayprovider: false,
}

export const SESSION_EXPIRED_MESSAGE = 'sessão Instagram expirada — recarregue o cookie'

export const POST_PAGE_SIZE = 12
export const DEFAULT_TIMEOUT_MS = 20000
export const UPLOAD_TIMEOUT_MS = 60000

export const WEB_FORM_PATH = '/api/v1/accounts/edit/web_form_data/'
export const ACCOUNT_EDIT_PATH = '/api/v1/web/accounts/edit/'
export const SSO_USERS_PATH = '/api/v1/web/fxcal/ig_sso_users/'
export const SSO_LOGIN_PATH = '/api/v1/web/fxcal/ig_sso_login/'
export const CONVERT_ACCOUNT_PATH = '/api/v1/business/account/convert_account/'
export const MEDIA_CONFIGURE_PATH = '/api/v1/media/configure/'
export const MEDIA_CONFIGURE_TO_CLIPS_PATH = '/api/v1/media/configure_to_clips/'
export const CLIPS_POLL_ATTEMPTS = 24
export const CLIPS_POLL_MS = 7000
