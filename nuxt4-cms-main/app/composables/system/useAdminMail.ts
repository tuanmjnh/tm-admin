import { storeToRefs } from 'pinia'
import { useMailStore } from '~~/app/stores/mail'

export const useAdminMail = () => {
  const store = useMailStore()
  const { mails, loading, canLoadMore, mailCursor } = storeToRefs(store)
  const toast = useToast()
  const { t } = useI18n()

  const fetchMails = async (params: any = {}, reset = false) => {
    if (store.loading.list && !reset) return
    if (reset) {
      store.resetState()
    }
    if (!store.canLoadMore && !reset) return

    store.setLoading('list', true)

    try {
      const res = await $api<IApiResponse<any[]>>('/api/v1/admin/settings/mail', {
        method: 'GET',
        query: {
          ...params,
          cursor: store.mailCursor || undefined
        }
      })

      const items = res.data
      if (items) {
        store.appendMails(items, reset)
        store.setCursor(res.nextCursor || null)
      }
    } catch (e: any) {
      // silent or toast
    } finally {
      store.setLoading('list', false)
    }
  }

  const deleteMail = async (id: string) => {
    store.setLoading('action', true)
    try {
      await $api(`/api/v1/admin/settings/mail/${id}`, { method: 'DELETE' })
      store.removeMail(id)
      toast.add({ title: t('success.delete'), color: 'success' })
      return true
    } catch (e: any) {
      toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return false
    } finally {
      store.setLoading('action', false)
    }
  }

  const sendMail = async (payload: any) => {
    store.setLoading('action', true)
    try {
      await $api('/api/v1/admin/settings/mail/send', {
        method: 'POST',
        body: payload
      })
      toast.add({ title: t('success.send_mail'), color: 'success' })
      return true
    } catch (e: any) {
      toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return false
    } finally {
      store.setLoading('action', false)
    }
  }

  const getMailDetail = async (id: string): Promise<any> => {
    store.setLoading('item', true)
    try {
      const res = await $api<IApiResponse<any>>(`/api/v1/admin/settings/mail/${id}`)
      return res.data
    } catch (e: any) {
      toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return null
    } finally {
      store.setLoading('item', false)
    }
  }

  return {
    mails,
    loading,
    canLoadMore,
    fetchMails,
    deleteMail,
    sendMail,
    getMailDetail,
    resetState: store.resetState
  }
}
