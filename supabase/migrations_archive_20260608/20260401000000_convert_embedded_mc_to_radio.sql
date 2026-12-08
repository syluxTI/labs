-- Convert textarea questions with embedded a/b/c/d multiple choice options
-- to proper radio type with structured config.
-- The frontend already parses these dynamically, but this normalizes the data.

DO $$
DECLARE
  rec RECORD;
  stem TEXT;
  opt_a TEXT;
  opt_b TEXT;
  opt_c TEXT;
  opt_d TEXT;
  raw_answer TEXT;
  answer_letter TEXT;
  resolved_answer TEXT;
  new_config JSONB;
  opts_arr JSONB;
BEGIN
  FOR rec IN
    SELECT id, text, config
    FROM trilhas_questions
    WHERE input_type = 'textarea'
      AND text ~ '\s[aA]\)\s'
      AND text ~ '\s[bB]\)\s'
      AND text ~ '\s[cC]\)\s'
      AND text ~ '\s[dD]\)\s'
  LOOP
    -- Extract stem: everything before ' a) ' (case-insensitive first match)
    stem := trim(regexp_replace(rec.text, '\s+[aA]\)\s.*$', ''));

    -- Extract options using regex capture
    -- Pattern: ... a) OPT_A b) OPT_B c) OPT_C d) OPT_D [trailing junk]
    opt_a := trim((regexp_match(rec.text, '[aA]\)\s*(.*?)\s*[bB]\)'))[1]);
    opt_b := trim((regexp_match(rec.text, '[bB]\)\s*(.*?)\s*[cC]\)'))[1]);
    opt_c := trim((regexp_match(rec.text, '[cC]\)\s*(.*?)\s*[dD]\)'))[1]);
    opt_d := trim((regexp_match(rec.text, '[dD]\)\s*(.*?)$'))[1]);

    -- Clean opt_d: remove trailing "Parte 2 ..." or trailing periods
    opt_d := regexp_replace(opt_d, '\s*Parte\s+\d+\s*[–—-].*$', '');
    opt_d := regexp_replace(opt_d, '\.\s*$', '');
    opt_d := trim(opt_d);

    -- Clean all options: remove trailing periods
    opt_a := regexp_replace(opt_a, '\.\s*$', '');
    opt_b := regexp_replace(opt_b, '\.\s*$', '');
    opt_c := regexp_replace(opt_c, '\.\s*$', '');

    -- Skip if any option is empty
    IF opt_a = '' OR opt_b = '' OR opt_c = '' OR opt_d = '' THEN
      CONTINUE;
    END IF;

    -- Resolve answer key
    raw_answer := coalesce(rec.config ->> 'answer', '');
    answer_letter := NULL;
    resolved_answer := NULL;

    -- Single letter answer: "a", "b", "c", "d"
    IF raw_answer ~ '^[a-dA-D]$' THEN
      answer_letter := lower(raw_answer);
    -- Verbose: "Resposta correta: b) ..."
    ELSIF raw_answer ~* '^Resposta\s+correta:\s*([a-dA-D])\)' THEN
      answer_letter := lower((regexp_match(raw_answer, '([a-dA-D])\)'))[1]);
    END IF;

    IF answer_letter IS NOT NULL THEN
      CASE answer_letter
        WHEN 'a' THEN resolved_answer := opt_a;
        WHEN 'b' THEN resolved_answer := opt_b;
        WHEN 'c' THEN resolved_answer := opt_c;
        WHEN 'd' THEN resolved_answer := opt_d;
        ELSE resolved_answer := NULL;
      END CASE;
    END IF;

    -- Build new config
    opts_arr := jsonb_build_array(opt_a, opt_b, opt_c, opt_d);
    IF resolved_answer IS NOT NULL THEN
      new_config := jsonb_build_object('options', opts_arr, 'answer', resolved_answer);
    ELSE
      new_config := jsonb_build_object('options', opts_arr);
    END IF;

    -- Update the question
    UPDATE trilhas_questions
    SET input_type = 'radio',
        text = stem,
        config = new_config
    WHERE id = rec.id;
  END LOOP;
END $$;
