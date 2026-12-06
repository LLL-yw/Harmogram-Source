import type {TdObject} from './Models';
export function inviteOptionLimit(raw:TdObject,maximum:number):number{
 const value=raw.value;if(raw['@type']!=='optionValueInteger'||typeof value!=='string'||!/^(0|[1-9]\d{0,3})$/.test(value)||Number(value)>maximum)throw new Error('共享邀请数量限制无法核对');return Number(value);
}
