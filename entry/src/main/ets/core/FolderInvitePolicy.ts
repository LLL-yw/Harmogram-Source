import {fixedInviteFolder} from './FolderFirstInviteProof';
export {inviteOptionLimit} from './FolderInviteLimits';
export function fixedSharedInviteFolder(value:unknown):boolean{
 try{fixedInviteFolder(value,true);return true;}catch(_){return false;}
}
