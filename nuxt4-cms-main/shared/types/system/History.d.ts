export { }

declare global {
  namespace Models {
    interface History {
      _id?: string
      docId: string
      modelName: string
      ip?: string
      by: {
        _id: string
        name?: string
        username?: string
        avatar?: string
      }
      at: number
      action: string
      changes?: any
      createdAt?: number
      updatedAt?: number
    }

    interface LogChangeOptions {
      model: any
      docId: any
      actor: any
      ip?: string | null
      before?: any
      after?: any
      action?: string
      session?: any
      customChanges?: any
    }
  }
}
