/* SORA SUSHI V5: GỢI Ý client cho Khoa tích hợp REST API.
   CHƯA ĐƯỢC NỐI VÀO js/app.js. Không gửi yêu cầu mạng khi chạy V5 demo.
   Endpoint / payload là bản ĐỀ XUẤT, cần thống nhất với Backend trước khi dùng.
   Cần xác thực/kiểm soát quyền/kiểm tra BR01–BR05 ở server. */
(function (root) {
  'use strict';
  class SoraApiError extends Error {
    constructor(message, status, code) {
      super(message); this.name='SoraApiError'; this.status=status; this.code=code;
    }
  }
  class SoraApiClient {
    constructor(baseUrl) {
      if (typeof baseUrl !== 'string' || !/^https?:\/\//.test(baseUrl))
        throw new TypeError('Cần URL HTTP(S) của Backend đã thống nhất với Khoa.');
      this.baseUrl=baseUrl.replace(/\/+$/, '');
    }
    async request(path, { method='GET', data, signal }={}) {
      const response = await fetch(this.baseUrl + path, {
        method,
        headers: { 'Accept':'application/json', ...(data===undefined?{}:{'Content-Type':'application/json'}) },
        credentials:'include', // đề xuất: cookie phiên HttpOnly, thêm CSRF khi triển khai
        body:data===undefined?undefined:JSON.stringify(data),signal
      });
      const json = (await response.text().then(t=>t?JSON.parse(t):null).catch(()=>null));
      if (!response.ok) throw new SoraApiError(json?.message || 'Yêu cầu thất bại',response.status,json?.code);
      return json;
    }
    availableTables(params) {
      const query=new URLSearchParams(params).toString();
      return this.request('/tables/availability?'+query);
    }
    createReservation(data) {return this.request('/reservations',{method:'POST',data});}
    lookupReservation(data) {return this.request('/reservations/lookup',{method:'POST',data});}
    editReservation(code,data) {return this.request('/reservations/'+encodeURIComponent(code),{method:'PATCH',data});}
    cancelReservation(code,data) {return this.request('/reservations/'+encodeURIComponent(code)+'/cancel',{method:'POST',data});}
    login(data) {return this.request('/auth/login',{method:'POST',data});}
    logout() {return this.request('/auth/logout',{method:'POST'});}
    staffReservations(params={}) {return this.request('/staff/reservations?'+new URLSearchParams(params));}
    checkIn(data) {return this.request('/staff/checkins',{method:'POST',data});}
    changeStatus(code,data) {return this.request('/staff/reservations/'+encodeURIComponent(code)+'/status',{method:'PATCH',data});}
    areas() {return this.request('/areas');}
    adminSaveArea(id,data) {return this.request('/admin/areas/'+(id?encodeURIComponent(id):''),{method:id?'PATCH':'POST',data});}
    adminSaveTable(id,data) {return this.request('/admin/tables/'+(id?encodeURIComponent(id):''),{method:id?'PATCH':'POST',data});}
  }
  root.SoraApiClient=SoraApiClient; root.SoraApiError=SoraApiError;
})(typeof window!=='undefined'?window:this);
