/** All member columns EXCEPT `pin` — use this instead of select("*") */
export const MEMBER_COLUMNS = "id,email,first_name,last_name,middle_name,contact_number,facebook_link,address,birthdate,photo_url,discipler_name,disciples,prospect_disciples,lifeline_leader,lifeline_co_leaders,lifeline_members,ministry_involvements,is_youth_ya_core,completed_reach,completed_fresh_start,completed_freedom_day,completed_grand_day,is_admin,nickname,gender,marital_status,spouse_name,children_names,father_name,mother_name,emergency_contact_name,emergency_contact_number,occupation,date_joined_ctjcc,spiritual_birthday,baptized_in_water,member_group,is_guest,privacy_consent_at,created_at,updated_at"

/**
 * What a list of people needs. Birthdate is here to work out Youth or YA on the
 * server; routes send the bracket, not the date. Contact details stay out: a
 * list of everyone's addresses should never sit in a browser tab.
 */
export const MEMBER_SUMMARY_COLUMNS =
  "id,first_name,last_name,nickname,birthdate,photo_url,is_admin,is_youth_ya_core,is_guest,created_at"
