{% assign pubs_by_year = site.data.publications.main | group_by: "year" %}
<div class="pub-head">
<h2 id="publications">Publications</h2>
<div class="pub-controls">
<div class="pub-filter" role="group" aria-label="Which papers to show">
  <button type="button" data-show="selected" aria-pressed="true">Selected</button>
  <button type="button" data-show="all" aria-pressed="false">All</button>
</div>
<div class="year-jump">
{% for group in pubs_by_year %}
  <a href="#year-{{ group.name }}">{{ group.name }}</a>
{% endfor %}
</div>
</div>
</div>

<div class="publications">
<ol class="bibliography">

{% assign last_year = "" %}
{% for link in site.data.publications.main %}

{% if link.year and link.year != last_year %}
<h2 class="year" id="year-{{ link.year }}">{{ link.year }}</h2>
{% assign last_year = link.year %}
{% endif %}

<li id="pub-{{ link.title | slugify }}"{% if link.collapsed %} class="is-collapsed"{% endif %}>
<button class="pub-fold" type="button" aria-expanded="{% if link.collapsed %}false{% else %}true{% endif %}" aria-label="{% if link.collapsed %}Show details{% else %}Hide details{% endif %}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
<div class="pub-row">
  <div class="col-sm-3 abbr" style="position: relative;padding-right: 15px;padding-left: 15px;">
    {% if link.teaser_film %}
    <div class="teaser teaser-anim teaser-film z-depth-1" data-src="./assets/teasers/{{ link.teaser_film }}.mp4"{% if link.teaser_hd %} data-hd="{{ link.teaser_hd }}"{% endif %}{% if link.teaser_dark %} data-src-dark="./assets/teasers/{{ link.teaser_film }}-dark.mp4"{% endif %}>
      {% assign teaser_alt = link.title | split: ':' | first | prepend: 'Video overview of ' | escape %}
      <img{% if link.teaser_dark %} class="ta-light"{% endif %} src="./assets/teasers/{{ link.teaser_film }}.webp" alt="{{ teaser_alt }}" width="960" height="540" loading="lazy" decoding="async">
      {% if link.teaser_dark %}<img class="ta-dark" src="./assets/teasers/{{ link.teaser_film }}-dark.webp" alt="{{ teaser_alt }}" width="960" height="540" loading="lazy" decoding="async">{% endif %}
      <video muted loop playsinline disablepictureinpicture preload="none" aria-hidden="true" tabindex="-1"></video>
    </div>
    {% elsif link.teaser %}
    <div class="teaser teaser-anim z-depth-1" data-src="./assets/teasers/{{ link.teaser }}-{theme}.mp4">
      {% assign teaser_alt = link.teaser_alt | default: link.title | escape %}
      <img class="ta-light" src="./assets/teasers/{{ link.teaser }}-light.webp" alt="{{ teaser_alt }}" width="480" height="300" loading="lazy" decoding="async">
      <img class="ta-dark" src="./assets/teasers/{{ link.teaser }}-dark.webp" alt="{{ teaser_alt }}" width="480" height="300" loading="lazy" decoding="async">
      <video muted loop playsinline disablepictureinpicture preload="none" aria-hidden="true" tabindex="-1"></video>
    </div>
    {% elsif link.image %}
    <img src="{{ link.image }}" alt="{{ link.title }}" class="teaser img-fluid z-depth-1" loading="lazy" decoding="async"{% if link.image_w %} width="{{ link.image_w }}" height="{{ link.image_h }}"{% endif %}>
    {% endif %}
    {% if link.conference_short %} 
    {% assign vparts = link.conference_short | split: ' ' %}{% assign vrest = link.conference_short | remove_first: vparts[0] | strip %}
    {% if vparts.size > 1 and vrest contains '20' %}<abbr class="badge venue"><span class="v-name">{{ vparts[0] }}</span><span class="v-year">{{ vrest }}</span></abbr>
    {% elsif link.conference_short == 'Preprint' %}<abbr class="badge venue is-preprint"><span class="v-name">Preprint</span></abbr>
    {% else %}<abbr class="badge venue"><span class="v-name">{{ link.conference_short }}</span></abbr>
    {% endif %}
    {% endif %}
  </div>
  <div class="col-sm-9" style="position: relative;padding-right: 15px;padding-left: 20px;">
      {% assign title_href = link.pdf | default: link.website %}<div class="title">{% if title_href %}<a href="{{ title_href }}">{{ link.title }}</a>{% else %}{{ link.title }}{% endif %}</div>
      <div class="author">{{ link.authors }}</div>
      <div class="periodical"><em>{{ link.conference }}</em></div>
      {% if link.conference2 %} 
      <div class="periodical"> Also at <em>{{ link.conference2 }}</em></div>
      {% endif %}
      {% if link.place %} 
      <div class="place">{{ link.place }}</div>
      {% endif %}
      {% if link.notes %} 
      <div class="notes"><strong> <i style="color:#e74d3c">{{ link.notes }}</i></strong></div>
      {% endif %}
    <div class="links">
      {% if link.pdf %} 
      <a href="{{ link.pdf }}" class="btn btn-sm z-depth-0" role="button" target="_blank" style="font-size:12px;">PDF</a>
      {% endif %}
      {% if link.website %} 
      <a href="{{ link.website }}" class="btn btn-sm z-depth-0" role="button" target="_blank" style="font-size:12px;">Website</a>
      {% endif %}
      {% if link.x %}
      <a href="{{ link.x }}" class="btn btn-sm z-depth-0" role="button" target="_blank" rel="noopener" aria-label="Post on X" title="Post on X" style="font-size:12px;">X</a>
      {% endif %}
      {% if link.video %} 
      <a href="{{ link.video }}" class="btn btn-sm z-depth-0" role="button" target="_blank" style="font-size:12px;">Video</a>
      {% endif %}
      {% if link.code %}
      <a href="{{ link.code }}" class="btn btn-sm z-depth-0" role="button" target="_blank" style="font-size:12px;"{% if link.badge %} data-stars="{{ link.badge | split: '?' | first }}.json"{% endif %}>Code</a>
      {% endif %}
      {% if link.dataset %}
      <a href="{{ link.dataset }}" class="btn btn-sm z-depth-0" role="button" target="_blank" rel="noopener" title="Dataset on Hugging Face" style="font-size:12px;">🤗 Dataset</a>
      {% endif %}
      {% if link.page %} 
      <a href="{{ link.page }}" class="btn btn-sm z-depth-0" role="button" target="_blank" style="font-size:12px;">Project Page</a>
      {% endif %}
      {% if link.abstract %}
      <a class="btn btn-sm z-depth-0 toggle-pub" role="button" data-target="abs-{{ forloop.index }}" style="font-size:12px;cursor:pointer;">Abstract</a>
      {% endif %}
      {% if link.bibtex %}
      <a class="btn btn-sm z-depth-0 toggle-pub" role="button" data-target="bib-{{ forloop.index }}" style="font-size:12px;cursor:pointer;">BibTeX</a>
      {% endif %}
      {% if link.others %} 
      {{ link.others }}
      {% endif %}
    </div>
    {% if link.abstract %}
    <div id="abs-{{ forloop.index }}" class="abstract hidden"><p>{{ link.abstract }}</p></div>
    {% endif %}
    {% if link.bibtex %}
    <div id="bib-{{ forloop.index }}" class="bibtex hidden"><button class="copy-bib" type="button">Copy</button><pre>{{ link.bibtex | xml_escape }}</pre></div>
    {% endif %}
  </div>
</div>
</li>

{% unless link.collapsed %}<br>{% endunless %}

{% endfor %}

</ol>
</div>

